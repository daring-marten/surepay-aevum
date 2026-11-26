// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestLite} from "./TestLite.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";

contract PayeeRegistryTest is TestLite {
    PayeeRegistry internal registry;
    address internal alice = address(0xA11CE);
    address internal bob = address(0xB0B);

    event NameRegistered(address indexed owner, bytes32 indexed nameKey, string name);

    function setUp() public {
        registry = new PayeeRegistry();
    }

    function testRegisterAndResolve() public {
        vm.prank(alice);
        registry.register("Acme Design Studio");

        (string memory name, bool registered) = registry.nameOf(alice);
        assertTrue(registered, "alice registered");
        assertEq(name, "Acme Design Studio", "display name kept");

        assertEq(registry.resolve("acme design studio"), alice, "lowercase resolve");
        assertEq(registry.resolve("ACME DESIGN STUDIO"), alice, "uppercase resolve");
        assertEq(registry.resolve("nobody here"), address(0), "unknown resolves to zero");
    }

    function testRegisterEmitsEvent() public {
        bytes32 key = registry.nameKeyOf("Acme Design Studio");
        vm.expectEmit(true, true, false, true);
        emit NameRegistered(alice, key, "Acme Design Studio");
        vm.prank(alice);
        registry.register("Acme Design Studio");
    }

    function testDuplicateNameReverts() public {
        vm.prank(alice);
        registry.register("Acme Design Studio");
        vm.expectRevert(PayeeRegistry.NameTaken.selector);
        vm.prank(bob);
        registry.register("ACME DESIGN STUDIO");
    }

    function testSecondNameReverts() public {
        vm.startPrank(alice);
        registry.register("Acme Design Studio");
        vm.expectRevert(PayeeRegistry.AlreadyRegistered.selector);
        registry.register("Acme Other");
        vm.stopPrank();
    }

    function testReleaseAndReregister() public {
        vm.startPrank(alice);
        registry.register("Acme Design Studio");
        registry.release();
        (, bool registered) = registry.nameOf(alice);
        assertFalse(registered, "released");
        registry.register("Acme Reborn");
        vm.stopPrank();

        assertEq(registry.resolve("acme design studio"), address(0), "old name free");
        assertEq(registry.resolve("acme reborn"), alice, "new name resolves");

        // The released name can be taken by someone else.
        vm.prank(bob);
        registry.register("Acme Design Studio");
        assertEq(registry.resolve("acme design studio"), bob, "bob took released name");
    }

    function testReleaseWithoutNameReverts() public {
        vm.expectRevert(PayeeRegistry.NotRegistered.selector);
        vm.prank(alice);
        registry.release();
    }

    function testCheckPayee() public {
        vm.prank(alice);
        registry.register("Acme Design Studio");

        (bool match_, string memory registeredName) = registry.checkPayee(alice, "acme design studio");
        assertTrue(match_, "exact match (case-insensitive)");
        assertEq(registeredName, "Acme Design Studio", "registered name returned");

        (bool noMatch, string memory actual) = registry.checkPayee(alice, "Acme Design Stud10");
        assertFalse(noMatch, "typo does not match");
        assertEq(actual, "Acme Design Studio", "actual name still returned for warning UI");

        (bool unregistered,) = registry.checkPayee(bob, "Acme Design Studio");
        assertFalse(unregistered, "unregistered payee never matches");
    }

    function testInvalidNamesRevert() public {
        vm.startPrank(alice);
        vm.expectRevert(PayeeRegistry.InvalidName.selector);
        registry.register("ab"); // too short
        vm.expectRevert(PayeeRegistry.InvalidName.selector);
        registry.register(" leading space");
        vm.expectRevert(PayeeRegistry.InvalidName.selector);
        registry.register("trailing space ");
        vm.expectRevert(PayeeRegistry.InvalidName.selector);
        registry.register("bad!chars");
        vm.expectRevert(PayeeRegistry.InvalidName.selector);
        registry.register("this name is definitely longer than forty-eight bytes yes");
        vm.stopPrank();
    }

    function testRecordOf() public {
        vm.warp(1_700_000_000);
        vm.prank(alice);
        registry.register("Acme Design Studio");
        (address owner, uint64 registeredAt, string memory displayName) = registry.recordOf("acme design studio");
        assertEq(owner, alice, "owner");
        assertEq(uint256(registeredAt), 1_700_000_000, "timestamp");
        assertEq(displayName, "Acme Design Studio", "display name");
    }
}
