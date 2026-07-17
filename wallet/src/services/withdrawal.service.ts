import {
    Wallet,
    HDNodeWallet,
    parseEther,
    formatEther
} from "ethers";

import { provider } from "../config/provider";
import { generateWallets } from "./wallet.service";
import { ENV } from "../config/env";
import { logBalanceChange } from "./logger.service";

export async function withdrawal(data: any) {

    try {

        console.log("======================================");
        console.log("STEP 1 : Withdrawal Request Received");
        console.log(data);
        console.log("======================================");

        const {
            from,
            destination,
            amount
        } = data;

        console.log("STEP 2 : Generating Managed Wallets");

        const wallets = generateWallets(
            ENV.WALLET_COUNT,
            ENV.MNEMONIC
        );

        console.log(`Generated ${wallets.length} wallets`);

        let walletIndex = -1;

        console.log("STEP 3 : Finding Sender Wallet");

        for (const wallet of wallets) {

            if (
                wallet.address.toLowerCase() ===
                from.toLowerCase()
            ) {

                walletIndex = wallet.index;

                console.log(
                    `Wallet Found at Index ${walletIndex}`
                );

                break;
            }
        }

        if (walletIndex === -1) {

            throw new Error(
                "Sender address is not managed by custody service."
            );
        }

        console.log("STEP 4 : Deriving Private Key");

        const derivedWallet =
            HDNodeWallet.fromPhrase(
                ENV.MNEMONIC,
                undefined,
                `m/44'/60'/0'/0/${walletIndex}`
            );

        console.log("Wallet Derived Successfully");

        const signer =
            new Wallet(
                derivedWallet.privateKey,
                provider
            );

        console.log("STEP 5 : Fetching Wallet Balance");

        const balance =
            await provider.getBalance(from);

        console.log(
            "Current Balance:",
            formatEther(balance),
            "ETH"
        );

        const value =
            parseEther(amount);

        console.log(
            "Requested Amount:",
            amount,
            "ETH"
        );

        console.log("STEP 6 : Fetching Gas Price");

        const feeData =
            await provider.getFeeData();

        const gasLimit = 21000n;

        const gasPrice =
            feeData.gasPrice ?? 0n;

        const gasCost =
            gasLimit * gasPrice;

        const required =
            value + gasCost;

        console.log(
            "Gas Cost:",
            formatEther(gasCost)
        );

        console.log(
            "Required Balance:",
            formatEther(required)
        );

        if (balance < required) {

            throw new Error(
                `Insufficient Balance. Available ${formatEther(balance)} ETH, Required ${formatEther(required)} ETH`
            );
        }

        console.log("STEP 7 : Broadcasting Transaction");

        const tx =
            await signer.sendTransaction({

                to: destination,

                value: value

            });

        console.log("======================================");
        console.log("Transaction Submitted Successfully");
        console.log("Hash:", tx.hash);
        console.log("======================================");

        console.log("STEP 8 : Writing Balance Logs");

        logBalanceChange(
            from,
            amount,
            "OUTFLOW",
            tx.hash
        );

        logBalanceChange(
            destination,
            amount,
            "INFLOW",
            tx.hash
        );

        console.log("Logs Updated");

        console.log("STEP 9 : Returning API Response");

        return {

            status: "BROADCASTED",

            broadcast: true,

            txHash: tx.hash,

            from,

            destination,

            amount

        };

    } catch (error: any) {

        console.log("======================================");
        console.log("WITHDRAWAL FAILED");
        console.log(error);
        console.log("======================================");

        throw error;
    }
}