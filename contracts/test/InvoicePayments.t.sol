// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestLite} from "./TestLite.sol";
import {InvoicePayments} from "../src/InvoicePayments.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {IERC20} from "../src/Interfaces.sol";

contract InvoicePaymentsTest is TestLite {
    MockUSD8 internal token;
    InvoicePayments internal invoices;

    uint256 internal merchantKey = 0x1111;
    uint256 internal payerKey = 0x2222;
    uint256 internal strangerKey = 0x3333;
    address internal merchant;
    address internal payer;
    address internal stranger;

    uint256 internal constant AMOUNT = 250e6; // 250 tUSD8

    event InvoiceCreated(bytes32 indexed invoiceId, address indexed merchant, uint256 amount, uint64 dueDate);
    event InvoicePaid(bytes32 indexed invoiceId, address indexed payer, uint256 amount);

    function setUp() public {
        token = new MockUSD8();
        invoices = new InvoicePayments(IERC20(address(token)));
        merchant = vm.addr(merchantKey);
        payer = vm.addr(payerKey);
        stranger = vm.addr(strangerKey);
        token.mint(payer, 10_000e6);
        token.mint(stranger, 10_000e6);
        vm.warp(1_700_000_000);
    }

    function _create() internal returns (bytes32 id) {
        vm.prank(merchant);
        id = invoices.createInvoice(AMOUNT, "Website redesign - milestone 1", 1_700_604_800, address(0));
    }

    function testCreateInvoice() public {
        bytes32 expectedId = invoices.invoiceIdAt(merchant, 0);
        vm.expectEmit(true, true, false, true);
        emit InvoiceCreated(expectedId, merchant, AMOUNT, 1_700_604_800);
        bytes32 id = _create();
        assertEq(id, expectedId, "id derivation");

        InvoicePayments.Invoice memory inv = invoices.getInvoice(id);
        assertEq(inv.merchant, merchant, "merchant");
        assertEq(inv.amount, AMOUNT, "amount");
        assertEq(inv.description, "Website redesign - milestone 1", "description");
        assertEq(uint256(inv.status), uint256(InvoicePayments.Status.Open), "open");
        assertEq(invoices.invoiceCount(merchant), 1, "count");
    }

    function testCreateValidation() public {
        vm.startPrank(merchant);
        vm.expectRevert(InvoicePayments.ZeroAmount.selector);
        invoices.createInvoice(0, "x", 0, address(0));
        vm.expectRevert(InvoicePayments.DueDateInPast.selector);
        invoices.createInvoice(1, "x", 1_699_999_999, address(0));
        vm.expectRevert(InvoicePayments.DescriptionTooLong.selector);
        invoices.createInvoice(
            1,
            "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            0,
            address(0)
        );
        vm.stopPrank();
    }

    function testPayInvoice() public {
        bytes32 id = _create();
        vm.startPrank(payer);
        token.approve(address(invoices), AMOUNT);
        vm.expectEmit(true, true, false, true);
        emit InvoicePaid(id, payer, AMOUNT);
        invoices.payInvoice(id);
        vm.stopPrank();

        assertTrue(invoices.isPaid(id), "paid flag");
        assertEq(token.balanceOf(merchant), AMOUNT, "merchant received");
        assertEq(token.balanceOf(payer), 10_000e6 - AMOUNT, "payer debited");

        InvoicePayments.Invoice memory inv = invoices.getInvoice(id);
        assertEq(inv.paidBy, payer, "paidBy");
        assertEq(uint256(inv.paidAt), 1_700_000_000, "paidAt");
    }

    function testDoublePayReverts() public {
        bytes32 id = _create();
        vm.startPrank(payer);
        token.approve(address(invoices), AMOUNT * 2);
        invoices.payInvoice(id);
        vm.expectRevert(InvoicePayments.InvoiceNotOpen.selector);
        invoices.payInvoice(id);
        vm.stopPrank();
    }

    function testPayWithoutAllowanceReverts() public {
        bytes32 id = _create();
        vm.expectRevert(); // token InsufficientAllowance bubbles up
        vm.prank(payer);
        invoices.payInvoice(id);
        assertFalse(invoices.isPaid(id), "still open after failed pay");
    }

    function testRestrictedPayer() public {
        vm.prank(merchant);
        bytes32 id = invoices.createInvoice(AMOUNT, "restricted", 0, payer);

        vm.startPrank(stranger);
        token.approve(address(invoices), AMOUNT);
        vm.expectRevert(InvoicePayments.WrongPayer.selector);
        invoices.payInvoice(id);
        vm.stopPrank();

        vm.startPrank(payer);
        token.approve(address(invoices), AMOUNT);
        invoices.payInvoice(id);
        vm.stopPrank();
        assertTrue(invoices.isPaid(id), "designated payer can pay");
    }

    function testCancelInvoice() public {
        bytes32 id = _create();
        vm.expectRevert(InvoicePayments.NotMerchant.selector);
        vm.prank(payer);
        invoices.cancelInvoice(id);

        vm.prank(merchant);
        invoices.cancelInvoice(id);

        vm.startPrank(payer);
        token.approve(address(invoices), AMOUNT);
        vm.expectRevert(InvoicePayments.InvoiceNotOpen.selector);
        invoices.payInvoice(id);
        vm.stopPrank();
    }

    function testUnknownInvoiceReverts() public {
        vm.expectRevert(InvoicePayments.InvoiceNotFound.selector);
        invoices.payInvoice(bytes32(uint256(12345)));
    }

    // --- Gasless (EIP-3009) ---

    function _signAuthorization(bytes32 invoiceId, uint256 key, uint256 validBefore)
        internal
        returns (uint8 v, bytes32 r, bytes32 s)
    {
        bytes32 typehash = keccak256(
            "ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
        );
        bytes32 nonce = invoices.authorizationNonce(invoiceId);
        bytes32 structHash =
            keccak256(abi.encode(typehash, vm.addr(key), address(invoices), AMOUNT, uint256(0), validBefore, nonce));
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), structHash));
        return vm.sign(key, digest);
    }

    function testPayGasless() public {
        bytes32 id = _create();
        uint256 validBefore = block.timestamp + 3600;
        (uint8 v, bytes32 r, bytes32 s) = _signAuthorization(id, payerKey, validBefore);

        // A relayer (stranger) submits; payer never sent a transaction.
        vm.prank(stranger);
        invoices.payInvoiceWithAuthorization(id, payer, 0, validBefore, v, r, s);

        assertTrue(invoices.isPaid(id), "paid via authorization");
        assertEq(token.balanceOf(merchant), AMOUNT, "merchant received");
        assertEq(token.balanceOf(payer), 10_000e6 - AMOUNT, "payer debited");
        assertTrue(token.authorizationState(payer, invoices.authorizationNonce(id)), "nonce consumed on token");
    }

    function testGaslessReplayReverts() public {
        bytes32 id = _create();
        uint256 validBefore = block.timestamp + 3600;
        (uint8 v, bytes32 r, bytes32 s) = _signAuthorization(id, payerKey, validBefore);
        invoices.payInvoiceWithAuthorization(id, payer, 0, validBefore, v, r, s);

        vm.expectRevert(InvoicePayments.InvoiceNotOpen.selector);
        invoices.payInvoiceWithAuthorization(id, payer, 0, validBefore, v, r, s);
    }

    function testGaslessSignatureBoundToInvoice() public {
        bytes32 idA = _create();
        vm.prank(merchant);
        bytes32 idB = invoices.createInvoice(AMOUNT, "second", 0, address(0));
        uint256 validBefore = block.timestamp + 3600;
        // Signature authorizes invoice A only; using it on B must fail at the token.
        (uint8 v, bytes32 r, bytes32 s) = _signAuthorization(idA, payerKey, validBefore);
        vm.expectRevert(); // InvalidSignature at the token (nonce differs)
        invoices.payInvoiceWithAuthorization(idB, payer, 0, validBefore, v, r, s);
        assertFalse(invoices.isPaid(idB), "B unpaid");
    }

    function testGaslessExpiredReverts() public {
        bytes32 id = _create();
        uint256 validBefore = block.timestamp + 60;
        (uint8 v, bytes32 r, bytes32 s) = _signAuthorization(id, payerKey, validBefore);
        vm.warp(validBefore + 1);
        vm.expectRevert(); // AuthorizationExpired at the token
        invoices.payInvoiceWithAuthorization(id, payer, 0, validBefore, v, r, s);
    }

    function testGaslessWrongSignerReverts() public {
        bytes32 id = _create();
        uint256 validBefore = block.timestamp + 3600;
        // Stranger signs, but claims `from` is payer.
        (uint8 v, bytes32 r, bytes32 s) = _signAuthorization(id, strangerKey, validBefore);
        vm.expectRevert(); // InvalidSignature at the token
        invoices.payInvoiceWithAuthorization(id, payer, 0, validBefore, v, r, s);
    }

    function testGaslessRestrictedPayerEnforced() public {
        vm.prank(merchant);
        bytes32 id = invoices.createInvoice(AMOUNT, "restricted", 0, payer);
        uint256 validBefore = block.timestamp + 3600;
        (uint8 v, bytes32 r, bytes32 s) = _signAuthorization(id, strangerKey, validBefore);
        vm.expectRevert(InvoicePayments.WrongPayer.selector);
        invoices.payInvoiceWithAuthorization(id, stranger, 0, validBefore, v, r, s);
    }
}
