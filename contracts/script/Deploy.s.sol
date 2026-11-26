// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {InvoicePayments} from "../src/InvoicePayments.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {IERC20} from "../src/Interfaces.sol";

/// @notice Minimal Foundry cheatcode surface for scripts (no forge-std needed).
interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envOr(string calldata name, address defaultValue) external returns (address);
}

/// @title Deploy SurePay (PayeeRegistry + InvoicePayments)
/// @dev Token selection:
///      - TOKEN env set        -> use that ERC-20.
///      - Aevum testnet (44005) / fork (440050) -> the real tUSD8.
///      - Local anvil (31337) without tUSD8     -> deploy MockUSD8.
///      Run:
///        forge script script/Deploy.s.sol --rpc-url aevum --legacy --broadcast \
///          --private-key $DEPLOYER_PRIVATE_KEY
contract Deploy {
    Vm internal constant vm = Vm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);
    address internal constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    function run() external returns (address registry, address invoices, address token) {
        token = vm.envOr("TOKEN", AEVUM_TUSD8);

        vm.startBroadcast();
        if (token.code.length == 0) {
            require(
                block.chainid == 31337 || block.chainid == 440050,
                "tUSD8 not found on this chain. Aevum testnet is 44005; set TOKEN to override."
            );
            token = address(new MockUSD8());
        }
        registry = address(new PayeeRegistry());
        invoices = address(new InvoicePayments(IERC20(token)));
        vm.stopBroadcast();
    }
}
