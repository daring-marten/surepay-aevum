// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PayeeRegistry — Confirmation of Payee for stablecoin payments
/// @notice A merchant registers a unique business name bound to their address.
///         Before paying, a payer (or their wallet/app) looks up the name that
///         belongs to the destination address and compares it with who they
///         *intended* to pay. A mismatch is caught before signing — the same
///         idea as the UK banking system's Confirmation of Payee check, which
///         exists to stop wrong-account and impersonation fraud.
/// @dev Names are unique after ASCII lower-casing. One active name per address.
///      Registration is first-come-first-served; names can be released and
///      re-registered by their owner.
contract PayeeRegistry {
    struct Record {
        address owner;
        uint64 registeredAt;
        string displayName;
    }

    uint256 internal constant MIN_NAME_BYTES = 3;
    uint256 internal constant MAX_NAME_BYTES = 48;

    mapping(bytes32 nameKey => Record) private _records;
    mapping(address owner => bytes32 nameKey) private _keyOf;

    event NameRegistered(address indexed owner, bytes32 indexed nameKey, string name);
    event NameReleased(address indexed owner, bytes32 indexed nameKey);

    error InvalidName();
    error NameTaken();
    error AlreadyRegistered();
    error NotRegistered();

    /// @notice Register `name` for the caller. The name must be free and the
    ///         caller must not already hold a name.
    function register(string calldata name) external {
        (bytes32 key,) = _normalize(name);
        if (_records[key].owner != address(0)) revert NameTaken();
        if (_keyOf[msg.sender] != bytes32(0)) revert AlreadyRegistered();
        _records[key] = Record({owner: msg.sender, registeredAt: uint64(block.timestamp), displayName: name});
        _keyOf[msg.sender] = key;
        emit NameRegistered(msg.sender, key, name);
    }

    /// @notice Release the caller's name so it (or another) can be registered again.
    function release() external {
        bytes32 key = _keyOf[msg.sender];
        if (key == bytes32(0)) revert NotRegistered();
        delete _keyOf[msg.sender];
        delete _records[key];
        emit NameReleased(msg.sender, key);
    }

    /// @notice The registered display name for an address, if any.
    function nameOf(address account) external view returns (string memory displayName, bool registered) {
        bytes32 key = _keyOf[account];
        if (key == bytes32(0)) return ("", false);
        return (_records[key].displayName, true);
    }

    /// @notice Resolve a business name to its owner's address (zero if unregistered).
    function resolve(string calldata name) external view returns (address owner) {
        (bytes32 key,) = _normalize(name);
        return _records[key].owner;
    }

    /// @notice Full record lookup by name.
    function recordOf(string calldata name)
        external
        view
        returns (address owner, uint64 registeredAt, string memory displayName)
    {
        (bytes32 key,) = _normalize(name);
        Record storage r = _records[key];
        return (r.owner, r.registeredAt, r.displayName);
    }

    /// @notice Confirmation-of-Payee check: does `expectedName` belong to `payee`?
    /// @return exactMatch true when the (case-insensitive) expected name is the
    ///         name registered for `payee`.
    /// @return registeredName the name actually registered for `payee` ("" if none),
    ///         so UIs can show "you are about to pay X" or warn on a mismatch.
    function checkPayee(address payee, string calldata expectedName)
        external
        view
        returns (bool exactMatch, string memory registeredName)
    {
        bytes32 payeeKey = _keyOf[payee];
        if (payeeKey == bytes32(0)) return (false, "");
        (bytes32 expectedKey,) = _normalize(expectedName);
        return (expectedKey == payeeKey, _records[payeeKey].displayName);
    }

    /// @notice The lookup key for a name (keccak256 of the lower-cased name).
    function nameKeyOf(string calldata name) external pure returns (bytes32) {
        (bytes32 key,) = _normalize(name);
        return key;
    }

    /// @dev Validates and lower-cases a name. Allowed: letters, digits, space,
    ///      dot, ampersand, apostrophe, hyphen. No leading/trailing space.
    function _normalize(string calldata name) internal pure returns (bytes32 key, string memory normalized) {
        bytes calldata b = bytes(name);
        uint256 len = b.length;
        if (len < MIN_NAME_BYTES || len > MAX_NAME_BYTES) revert InvalidName();
        bytes memory out = new bytes(len);
        for (uint256 i = 0; i < len; i++) {
            bytes1 c = b[i];
            if (c >= 0x41 && c <= 0x5A) c = bytes1(uint8(c) + 32); // A-Z -> a-z
            bool ok = (c >= 0x61 && c <= 0x7A) // a-z
                || (c >= 0x30 && c <= 0x39) // 0-9
                || c == 0x20 // space
                || c == 0x2E // .
                || c == 0x26 // &
                || c == 0x27 // '
                || c == 0x2D; // -
            if (!ok) revert InvalidName();
            out[i] = c;
        }
        if (out[0] == 0x20 || out[len - 1] == 0x20) revert InvalidName();
        normalized = string(out);
        key = keccak256(out);
    }
}
