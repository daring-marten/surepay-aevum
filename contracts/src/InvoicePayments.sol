// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20, IERC3009} from "./Interfaces.sol";
import {SafeTransfer} from "./SafeTransfer.sol";

/// @title InvoicePayments — stablecoin invoices with verified payees
/// @notice A merchant creates an invoice (amount, description, due date,
///         optional restricted payer) and shares its id/link. The payer pays
///         the exact amount in tUSD8, either:
///           1. directly (`payInvoice`: approve + pay, payer spends gas), or
///           2. gaslessly (`payInvoiceWithAuthorization`: payer signs an
///              EIP-3009 authorization off-chain; anyone — a relayer, the
///              merchant, the payer — submits it and covers the gas).
///         Funds settle straight to the merchant; the `InvoicePaid` event is
///         the on-chain receipt. Pair with PayeeRegistry so payers can verify
///         *who* the merchant address belongs to before signing.
/// @dev The amount is read from the invoice itself (never a caller-supplied
///      parameter), so a relayer cannot alter what an authorization pays.
///      The EIP-3009 nonce is bound to the invoice id, so a signature made
///      for one invoice cannot be replayed against another.
contract InvoicePayments {
    using SafeTransfer for IERC20;

    enum Status {
        Open,
        Paid,
        Cancelled
    }

    struct Invoice {
        address merchant;
        address payer; // address(0) = anyone may pay
        uint256 amount; // token base units (tUSD8 has 6 decimals)
        uint64 createdAt;
        uint64 dueDate; // 0 = no due date
        uint64 paidAt;
        address paidBy;
        Status status;
        string description;
    }

    uint256 internal constant MAX_DESCRIPTION_BYTES = 140;

    IERC20 public immutable token;

    mapping(bytes32 invoiceId => Invoice) private _invoices;
    mapping(address merchant => uint256 count) private _counters;
    uint256 private _guard = 1;

    event InvoiceCreated(bytes32 indexed invoiceId, address indexed merchant, uint256 amount, uint64 dueDate);
    event InvoicePaid(bytes32 indexed invoiceId, address indexed payer, uint256 amount);
    event InvoiceCancelled(bytes32 indexed invoiceId);

    error ZeroAmount();
    error ZeroAddress();
    error DescriptionTooLong();
    error DueDateInPast();
    error InvoiceNotFound();
    error InvoiceNotOpen();
    error WrongPayer();
    error NotMerchant();
    error Reentrant();

    modifier nonReentrant() {
        if (_guard != 1) revert Reentrant();
        _guard = 2;
        _;
        _guard = 1;
    }

    constructor(IERC20 token_) {
        if (address(token_) == address(0)) revert ZeroAddress();
        token = token_;
    }

    /// @notice Create an invoice payable to the caller.
    /// @param amount Exact amount to pay, in token base units.
    /// @param description Short human-readable note (max 140 bytes), stored on-chain.
    /// @param dueDate Unix timestamp, or 0 for no due date.
    /// @param payer Restrict payment to this address, or address(0) for anyone.
    /// @return invoiceId Unguessable id derived from merchant + per-merchant counter.
    function createInvoice(uint256 amount, string calldata description, uint64 dueDate, address payer)
        external
        returns (bytes32 invoiceId)
    {
        if (amount == 0) revert ZeroAmount();
        if (bytes(description).length > MAX_DESCRIPTION_BYTES) revert DescriptionTooLong();
        if (dueDate != 0 && dueDate <= block.timestamp) revert DueDateInPast();

        invoiceId = keccak256(abi.encode(address(this), msg.sender, _counters[msg.sender]++));
        _invoices[invoiceId] = Invoice({
            merchant: msg.sender,
            payer: payer,
            amount: amount,
            createdAt: uint64(block.timestamp),
            dueDate: dueDate,
            paidAt: 0,
            paidBy: address(0),
            status: Status.Open,
            description: description
        });
        emit InvoiceCreated(invoiceId, msg.sender, amount, dueDate);
    }

    /// @notice Pay an invoice with tokens approved to this contract.
    function payInvoice(bytes32 invoiceId) external nonReentrant {
        Invoice storage inv = _openInvoice(invoiceId, msg.sender);
        _markPaid(invoiceId, inv, msg.sender);
        token.safeTransferFrom(msg.sender, inv.merchant, inv.amount);
    }

    /// @notice Pay an invoice with an EIP-3009 `ReceiveWithAuthorization`
    ///         signed by `from`. The signed value must equal the invoice
    ///         amount and the nonce must be `authorizationNonce(invoiceId)`;
    ///         `to` in the signed message must be this contract.
    function payInvoiceWithAuthorization(
        bytes32 invoiceId,
        address from,
        uint256 validAfter,
        uint256 validBefore,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant {
        Invoice storage inv = _openInvoice(invoiceId, from);
        _markPaid(invoiceId, inv, from);
        IERC3009(address(token))
            .receiveWithAuthorization(
                from, address(this), inv.amount, validAfter, validBefore, authorizationNonce(invoiceId), v, r, s
            );
        token.safeTransfer(inv.merchant, inv.amount);
    }

    /// @notice Cancel an open invoice. Merchant only; paid invoices are final.
    function cancelInvoice(bytes32 invoiceId) external {
        Invoice storage inv = _invoices[invoiceId];
        if (inv.merchant == address(0)) revert InvoiceNotFound();
        if (inv.merchant != msg.sender) revert NotMerchant();
        if (inv.status != Status.Open) revert InvoiceNotOpen();
        inv.status = Status.Cancelled;
        emit InvoiceCancelled(invoiceId);
    }

    /// @notice The EIP-3009 nonce a payer must sign to pay `invoiceId` gaslessly.
    function authorizationNonce(bytes32 invoiceId) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), invoiceId));
    }

    function getInvoice(bytes32 invoiceId) external view returns (Invoice memory) {
        return _invoices[invoiceId];
    }

    function isPaid(bytes32 invoiceId) external view returns (bool) {
        return _invoices[invoiceId].status == Status.Paid;
    }

    /// @notice How many invoices a merchant has created (ids are sequential per merchant).
    function invoiceCount(address merchant) external view returns (uint256) {
        return _counters[merchant];
    }

    /// @notice Recompute the id of a merchant's n-th invoice (0-based).
    function invoiceIdAt(address merchant, uint256 index) external view returns (bytes32) {
        return keccak256(abi.encode(address(this), merchant, index));
    }

    function _openInvoice(bytes32 invoiceId, address payer) private view returns (Invoice storage inv) {
        inv = _invoices[invoiceId];
        if (inv.merchant == address(0)) revert InvoiceNotFound();
        if (inv.status != Status.Open) revert InvoiceNotOpen();
        if (inv.payer != address(0) && inv.payer != payer) revert WrongPayer();
    }

    function _markPaid(bytes32 invoiceId, Invoice storage inv, address payer) private {
        inv.status = Status.Paid;
        inv.paidAt = uint64(block.timestamp);
        inv.paidBy = payer;
        emit InvoicePaid(invoiceId, payer, inv.amount);
    }
}
