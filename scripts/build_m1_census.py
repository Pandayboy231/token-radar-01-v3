#!/usr/bin/env python3
"""M1 Census, Source Registry, and Snapshot Audit Generator.

Produces:
  - data/snapshot-audit.json
  - data/classification.json
  - data/sources.json

Strictly separates sealed snapshot facts (2026-11-14) from primary-source web
verification metadata (accessed 2026-12-01). No external prices or valuations
are introduced.
"""
from __future__ import annotations

import collections
import hashlib
import json
import pathlib
import re
from typing import Any

SNAP_PATH = pathlib.Path(
    r"C:\Users\sanim\.gemini\antigravity\brain\77e06804-d47b-48e0-8544-5cf4b56b5480"
    r"\scratch\live-official\kit\token-radar-01-kit\input\snapshot.json"
)
REPO_ROOT = pathlib.Path(r"e:\make.fun\token-radar-01-fresh-20261201")
DATA_DIR = REPO_ROOT / "data"

VERSIONED_RE = re.compile(r"\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$")
WRAPPED_RE = re.compile(r"\b(wrapped|staked|staking)\b", re.I)
EXCH_PREFIX_RE = re.compile(
    r"^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b", re.I
)
EXCL_CATEGORIES = {
    "Bridge",
    "Canonical Bridge",
    "Liquid Staking",
    "Liquid Restaking",
    "Restaked BTC",
    "CEX",
}

# Structural non-governance receipt/commodity/chain tokens among mcap_usd > 0 rows
NON_COMP_RECEIPT_OR_CHAIN_PEERS = {
    "astar-dapps-staking": ("PEER_EXCL_CHAIN", "L1 chain native token (ASTR) counted under dApp staking", "src-snapshot"),
    "sdai": ("PEER_EXCL_RECEIPT", "Yield-bearing DAI deposit receipt token (sDAI), mcap tracks deposited TVL (~1.0x)", "src-snapshot"),
    "stusdt": ("PEER_EXCL_RECEIPT", "Staked USDT receipt token (STUSDT), not an independent protocol governance token", "src-snapshot"),
    "looped-hype": ("PEER_EXCL_RECEIPT", "Looped HYPE vault receipt token (LHYPE), mcap tracks vault TVL (~1.0x)", "src-snapshot"),
    "uranium.io": ("PEER_EXCL_COMMODITY", "Tokenized physical uranium RWA asset (xU3O8), not a protocol token", "src-snapshot"),
}

# Verified existing-token, parent-token, or chain-native products absent token markers in DefiLlama
VERIFIED_TOKEN_OR_NATIVE_EXCLUSIONS: dict[str, tuple[str, str, str, list[str]]] = {
    # Snapshot-internal token family matches
    "solv-strategies": ("EXCL_SNAPSHOT_FAMILY", "solv", "Product of Solv Protocol, which carries SOLV in snapshot (solv-basis-trading, solv-rwa)", ["src-snapshot"]),
    "manta-cedefi": ("EXCL_SNAPSHOT_FAMILY", "manta", "Product of Manta Network, which trades MANTA in snapshot (manta-pacific)", ["src-snapshot"]),
    "gmx-solana": ("EXCL_SNAPSHOT_FAMILY", "gmx", "Solana deployment of GMX, which carries GMX in snapshot (gmx-evm)", ["src-snapshot"]),
    "kava-mint": ("EXCL_SNAPSHOT_FAMILY", "kava", "CDP module of Kava ecosystem, which trades KAVA/HARD in snapshot (kava-lend)", ["src-snapshot"]),
    "metalx-swap": ("EXCL_SNAPSHOT_FAMILY", "metalx", "DEX module of Metal X / XPR ecosystem, linked to metalx-lending (LOAN) in snapshot", ["src-snapshot"]),
    "flying-tulip-ftusd": ("EXCL_SNAPSHOT_FAMILY", "flying-tulip", "Yield wrapper of Flying Tulip, which trades FT in snapshot (flying-tulip-lend)", ["src-snapshot"]),
    # Primary-source verified parent-token / chain-native / stablecoin infrastructure
    "ipor-fusion": ("EXCL_VERIFIED_TOKEN", "ipor", "Vault product of IPOR Protocol, whose IPOR governance token already trades", ["src-defillama-ipor"]),
    "circle-gateway": ("EXCL_VERIFIED_INFRA", "circle", "Circle USDC cross-chain transfer infrastructure; not an independent pre-token DeFi protocol", ["src-circle"]),
    "usdcx": ("EXCL_VERIFIED_WRAPPER", "circle", "USDC wrapper/bridged representation rather than an independent protocol awaiting a token", ["src-circle"]),
    "stellar-defi-hub": ("EXCL_VERIFIED_CHAIN_NATIVE", "stellar", "Stellar ecosystem hub tied to live native XLM rather than an independent protocol token", ["src-stellar"]),
    "stellar-amm": ("EXCL_VERIFIED_CHAIN_NATIVE", "stellar", "Enshrined Stellar ledger AMM (XLM native protocol)", ["src-stellar"]),
    "stellar-dex": ("EXCL_VERIFIED_CHAIN_NATIVE", "stellar", "Enshrined Stellar ledger orderbook DEX (XLM native protocol)", ["src-stellar"]),
    "xrpl-dex": ("EXCL_VERIFIED_CHAIN_NATIVE", "xrpl", "Enshrined XRP Ledger native DEX (XRP native ledger feature)", ["src-xrpl"]),
    "loopscale-lending": ("EXCL_VERIFIED_TOKEN", "formation-orca", "Integrated under Formation ecosystem using live ORCA token", ["src-loopscale"]),
    "loopscale-curation": ("EXCL_VERIFIED_TOKEN", "formation-orca", "Curation arm of Loopscale under Formation/ORCA ecosystem", ["src-loopscale"]),
    "bitfi-basis": ("EXCL_VERIFIED_TOKEN", "bitfi", "BitFi has an established native token BFI (ERC-20 OFT)", ["src-bitfi"]),
    "flux-finance": ("EXCL_VERIFIED_TOKEN", "ondo", "Lending protocol built by Ondo Finance (ONDO already trades)", ["src-ondo"]),
    "anemoy-capital": ("EXCL_VERIFIED_TOKEN", "centrifuge", "Centrifuge ecosystem RWA manager (CFG already trades)", ["src-centrifuge"]),
    "apex-omni": ("EXCL_VERIFIED_TOKEN", "apex", "Perps product of ApeX Protocol (APEX already trades)", ["src-apex"]),
    "bouncebit-prime": ("EXCL_VERIFIED_TOKEN", "bouncebit", "Yield product of BounceBit (BB already trades)", ["src-bouncebit"]),
    "boros": ("EXCL_VERIFIED_TOKEN", "pendle", "Interest-rate derivatives venue built by Pendle (PENDLE already trades)", ["src-pendle"]),
    "bucket-cdp": ("EXCL_VERIFIED_TOKEN", "bucket", "Bucket Protocol on Sui (BUT token trades)", ["src-bucket"]),
    "xion-finance": ("EXCL_VERIFIED_CHAIN_NATIVE", "xion", "XION L1 chain ecosystem (XION token trades)", ["src-xion"]),
    "chain-fusion": ("EXCL_VERIFIED_CHAIN_NATIVE", "icp", "Internet Computer native Chain Fusion BTC bridge/integration (ICP trades)", ["src-icp"]),
    "rif-on-chain": ("EXCL_VERIFIED_TOKEN", "rootstock-rif", "Rootstock Infrastructure Framework DeFi protocol (RIF token trades)", ["src-rif"]),
    "bitlayer-ybtc-family": ("EXCL_VERIFIED_TOKEN", "bitlayer", "Bitlayer BTC ecosystem product (BTR token)", ["src-bitlayer"]),
}

# Shared multi-slug pre-token families kept on the board (for overlap disclosure, never summing TVL)
PRETOKEN_FAMILY_MAP: dict[str, str] = {
    "figure-markets-prime": "figure-markets",
    "figure-markets-exchange": "figure-markets",
    "avant-avusd": "avant",
    "avant-aveth": "avant",
    "theo-network-thusd": "theo-network",
    "theo-network-thbill": "theo-network",
    "felix-vaults": "felix",
    "felix-cdp": "felix",
    "exponent-yield-exchange": "exponent",
    "exponent-strategy-vaults": "exponent",
    "ultrayield-curator": "ultrayield",
    "ultrayield-vaults": "ultrayield",
    "plasma-one": "plasma",
    "plasma-saving-vaults": "plasma",
    "d2-finance": "d2-neutral",
    "neutral-trade": "d2-neutral",
}

# Entity qualification flags for watchlist and notable candidates
ENTITY_FLAGS: dict[str, dict[str, Any]] = {
    "usdd": {
        "flag": "stablecoin_or_receipt",
        "ambiguity": True,
        "note": "Over-collateralized TRON/multi-chain stablecoin (USDD), not a speculative governance token; kept as required watchlist conditional scenario.",
        "sources": ["src-usdd"],
    },
    "lightning-network": {
        "flag": "chain_or_infra",
        "ambiguity": True,
        "note": "Open Bitcoin Layer-2 payment channel network; has no issuer or native governance token. Kept as required watchlist conditional scenario with research-only route.",
        "sources": ["src-lightning"],
    },
    "bittensor-dtao": {
        "flag": "ecosystem_token_adjacent",
        "ambiguity": True,
        "note": "Dynamic TAO subnet AMM mechanism built on live TAO and subnet alpha tokens; no standalone dTAO governance token. Kept as required watchlist row.",
        "sources": ["src-bittensor"],
    },
    "plume-vaults": {
        "flag": "ecosystem_token_adjacent",
        "ambiguity": True,
        "note": "Nest RWA vaults integrated with Plume Network (PLUME token exists); Season 1 PNP ended. Kept as required watchlist row with ecosystem caveat.",
        "sources": ["src-plume"],
    },
    "hive-protocol": {
        "flag": "ecosystem_token_adjacent",
        "ambiguity": True,
        "note": "Staking portal on B2 Network (B2 token trades in snapshot as b2-buzz); kept as required watchlist row with parent-chain caveat.",
        "sources": ["src-hive-b2"],
    },
    "mezo-earn": {
        "flag": "ecosystem_token_adjacent",
        "ambiguity": False,
        "note": "Mezo Bitcoin-native ve(3,3) incentive engine using veBTC and veMEZO mechanics.",
        "sources": ["src-mezo"],
    },
    "reti-pooling": {
        "flag": "chain_or_infra",
        "ambiguity": True,
        "note": "Non-custodial Algorand consensus staking pool built with Algorand Foundation/TxnLab; earns ALGO consensus rewards rather than a confirmed standalone token.",
        "sources": ["src-reti"],
    },
    "noble": {
        "flag": "chain_or_infra",
        "ambiguity": False,
        "note": "Cosmos SDK native asset-issuance appchain (USDC hub); no confirmed governance token.",
        "sources": ["src-noble"],
    },
    "lofty": {
        "flag": "kyc_or_restricted",
        "ambiguity": False,
        "note": "Fractionalized US real-estate RWA marketplace on Algorand; requires KYC/jurisdiction eligibility before investing.",
        "sources": ["src-lofty"],
    },
    "opentrade": {
        "flag": "kyc_or_restricted",
        "ambiguity": False,
        "note": "Institutional RWA stablecoin yield infrastructure; direct vault access typically requires institutional/partner onboarding.",
        "sources": ["src-opentrade"],
    },
    "valos": {
        "flag": "kyc_or_restricted",
        "ambiguity": False,
        "note": "Private credit RWA vaults on Monad lending to institutional market makers; check whitelist/KYC eligibility before deposit.",
        "sources": ["src-valos"],
    },
    "figure-markets-prime": {
        "flag": "kyc_or_restricted",
        "ambiguity": True,
        "note": "Regulated self-custody lending/ATS platform by Figure Markets; requires account onboarding/KYC.",
        "sources": ["src-figure"],
    },
    "figure-markets-exchange": {
        "flag": "kyc_or_restricted",
        "ambiguity": True,
        "note": "Regulated ATS exchange by Figure Markets; shares corporate parent with figure-markets-prime.",
        "sources": ["src-figure"],
    },
    "sygnum-fiusd-liquidity-fund": {
        "flag": "kyc_or_restricted",
        "ambiguity": True,
        "note": "Bank-issued institutional liquidity fund; restricted to qualified/KYC investors.",
        "sources": ["src-snapshot"],
    },
    "steakhouse-financial": {
        "flag": "institutional_curator",
        "ambiguity": False,
        "note": "Risk curator managing Morpho/Sky/Box vaults; TVL overlaps underlying host lending protocols (do not double-count capital).",
        "sources": ["src-steakhouse", "src-morpho"],
    },
    "gauntlet": {
        "flag": "institutional_curator",
        "ambiguity": False,
        "note": "Quantitative risk curator on Morpho (Prime/Balanced/Frontier vaults); TVL overlaps host markets.",
        "sources": ["src-gauntlet", "src-morpho"],
    },
    "sentora-curator": {
        "flag": "institutional_curator",
        "ambiguity": False,
        "note": "Institutional risk curator (Sentora vaults on Morpho/Aave); TVL overlaps host markets; no native token.",
        "sources": ["src-sentora"],
    },
}

SOURCES = [
    {"id": "src-snapshot", "publisher": "make.fun / DefiLlama", "url": "https://api.llama.fi/protocols", "access_date": "2026-12-01", "evidence_date": "2026-11-14", "claim": "Sealed 758-protocol snapshot, 40-slug watchlist, TVL, 7d change, listed_at, mcap_usd, gecko_id, symbol", "limits": "Single cross-section; parentProtocol omitted; listed_at is DefiLlama tracking start"},
    {"id": "src-steakhouse", "publisher": "Steakhouse Financial", "url": "https://www.steakhouse.financial/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Morpho USDC/ETH vault curation, MetaOracle and Box Vault architecture", "limits": "Curator fee business model; no confirmed token launch"},
    {"id": "src-gauntlet", "publisher": "Gauntlet", "url": "https://docs.gauntlet.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Morpho VaultBook risk tiers (Prime, Balanced/Core, Frontier)", "limits": "Risk manager; no confirmed token launch"},
    {"id": "src-morpho", "publisher": "Morpho", "url": "https://docs.morpho.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Morpho Vaults curator/allocator mechanics and timelock security", "limits": "Host protocol; MORPHO token is separate from curators"},
    {"id": "src-veda", "publisher": "Veda", "url": "https://veda.tech/", "access_date": "2026-12-01", "evidence_date": None, "claim": "BoringVault modular multi-chain vault execution infrastructure", "limits": "Infrastructure layer powering partner vaults"},
    {"id": "src-usdd", "publisher": "USDD", "url": "https://usdd.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Crypto-collateralized stablecoin on TRON/Ethereum/BNB using Smart Allocator", "limits": "Stablecoin product rather than equity-like governance token"},
    {"id": "src-bittensor", "publisher": "Bittensor", "url": "https://docs.bittensor.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Dynamic TAO (dTAO) subnet alpha AMM staking built on TAO", "limits": "TAO already trades; dTAO is subnet emission/AMM mechanism"},
    {"id": "src-plume", "publisher": "Plume Network", "url": "https://plume.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Nest RWA yield vaults integrated with PLUME token; Season 1 PNP ended", "limits": "PLUME native token exists; future vault incentives unconfirmed"},
    {"id": "src-lightning", "publisher": "Bitcoin Lightning Network", "url": "https://lightning.network/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Open Bitcoin payment channel network with no native governance token", "limits": "No token issuer; routing requires node ops and BTC liquidity"},
    {"id": "src-symbiotic", "publisher": "Symbiotic", "url": "https://docs.symbiotic.fi/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Permissionless modular restaking vaults and points accrual", "limits": "Points carry no guaranteed token conversion"},
    {"id": "src-upshift", "publisher": "Upshift", "url": "https://docs.upshift.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Institutional curated yield vaults with seasonal points program", "limits": "Withdrawal cooldowns depend on specific vault strategy"},
    {"id": "src-lagoon", "publisher": "Lagoon Finance", "url": "https://lagoon.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "ERC-7540 asynchronous non-custodial vault infrastructure", "limits": "Async settlement epochs delay redemptions"},
    {"id": "src-curvance", "publisher": "Curvance", "url": "https://docs.curvance.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Modular lending/borrowing markets on Monad and EVM with points", "limits": "Leverage carries liquidation risk"},
    {"id": "src-tydro", "publisher": "Tydro", "url": "https://tydro.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Aave V3-based lending/borrowing protocol on Ink L2", "limits": "Points/ecosystem rewards unconfirmed for standalone token"},
    {"id": "src-infinifi", "publisher": "infiniFi", "url": "https://docs.infinifi.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Fractional-reserve stablecoin yield protocol (iUSD, siUSD, liUSD) with points", "limits": "Locked liUSD tranches restrict early exit"},
    {"id": "src-onre", "publisher": "OnRe", "url": "https://docs.onre.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Licensed collateralized reinsurance RWA protocol on Solana (ONyc)", "limits": "Insurance underwriting risk and redemption windows"},
    {"id": "src-opentrade", "publisher": "OpenTrade", "url": "https://opentrade.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Institutional stablecoin treasury and RWA lending vaults", "limits": "Partner/institutional eligibility restrictions"},
    {"id": "src-lofty", "publisher": "Lofty", "url": "https://lofty.ai/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Tokenized fractional US rental real estate ASAs on Algorand", "limits": "Requires KYC and securities-compliant account"},
    {"id": "src-r25", "publisher": "R25", "url": "https://www.r25.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Modular RWA vault and Curator Studio on Pharos and Sui", "limits": "New chain liquidity and vault exit terms vary"},
    {"id": "src-valos", "publisher": "Valos", "url": "https://valos.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Private credit protocol on Monad for institutional market-maker loans", "limits": "Credit default and onboarding eligibility checks required"},
    {"id": "src-ember", "publisher": "Ember Protocol", "url": "https://learn.ember.so/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Multi-chain tokenized credit and RWA vaults on EVM/Sui", "limits": "Vault redemption schedules vary by strategy"},
    {"id": "src-doppler", "publisher": "Doppler Finance", "url": "https://docs.doppler.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "XRPL/Ethereum XRPfi yield vaults using institutional custody (Fireblocks)", "limits": "CeDeFi custodial and strategy counterparty risk"},
    {"id": "src-b14g", "publisher": "b14g", "url": "https://app.b14g.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Bitcoin merge-restaking layer on Core/Babylon", "limits": "Dual-staking native token slashing and unbonding period"},
    {"id": "src-hive-b2", "publisher": "B2 Network Hive", "url": "https://hive.bsquared.network/", "access_date": "2026-12-01", "evidence_date": None, "claim": "B2 Network BTC staking portal earning B2 rewards", "limits": "Tied to B2 token rather than independent Hive token"},
    {"id": "src-noble", "publisher": "Noble", "url": "https://noble.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Cosmos IBC native USDC and RWA issuance chain", "limits": "Infrastructure chain; no confirmed airdrop or token"},
    {"id": "src-reti", "publisher": "Reti Pooling / Nodely", "url": "https://nodely.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Non-custodial Algorand consensus staking pools", "limits": "Public-good consensus infrastructure; ALGO rewards only"},
    {"id": "src-mezo", "publisher": "Mezo", "url": "https://mezo.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Bitcoin-native veBTC/veMEZO gauge and MUSD borrow/earn system", "limits": "Lockup duration required for ve positions"},
    {"id": "src-firelight", "publisher": "Firelight", "url": "https://docs.firelight.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Flare Network stXRP/FXRP staking and vault coverage protocol", "limits": "Slashing/coverage claim risk on covered vaults"},
    {"id": "src-sentora", "publisher": "Sentora", "url": "https://vaults.sentora.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Institutional risk curator managing Morpho/Aave vaults; no native token", "limits": "Curator fee model; overlapping host TVL"},
    {"id": "src-polymarket", "publisher": "Polymarket", "url": "https://docs.polymarket.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "USDC/CTF prediction market on Polygon; no live native token", "limits": "Geo-restrictions apply (US restricted on international venue); outcome risk"},
    {"id": "src-cian", "publisher": "CIAN", "url": "https://cian.app/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Automated yield layer vaults; pre-TGE", "limits": "Strategy leverage and smart-contract risk"},
    {"id": "src-defisaver", "publisher": "DeFi Saver", "url": "https://docs.defisaver.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Non-custodial CDP/lending automation dashboard; service fee model, no token", "limits": "Protocol has historically operated without a native token"},
    {"id": "src-mellow", "publisher": "Mellow Finance", "url": "https://mellow.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Modular restaking vaults (Symbiotic ecosystem) with points", "limits": "Withdrawal queue depends on underlying LRT/vault"},
    {"id": "src-bitfi", "publisher": "BitFi", "url": "https://docs.bitfi.one/", "access_date": "2026-12-01", "evidence_date": None, "claim": "BFI native tokenomics (ERC-20 OFT)", "limits": "Excluded as existing/scheduled token family"},
    {"id": "src-figure", "publisher": "Figure Markets", "url": "https://docs.figure.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Regulated self-custody ATS exchange and prime lending; no standalone utility token", "limits": "KYC/regulated onboarding required"},
    {"id": "src-theo", "publisher": "Theo Network", "url": "https://docs.theo.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "RWA/yield products (thUSD, thBILL) with no standalone governance token", "limits": "Check current regional eligibility and redemption queue"},
    {"id": "src-extended", "publisher": "Extended Exchange", "url": "https://docs.extended.exchange/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Perpetuals DEX with points program targeting upcoming XTEN token", "limits": "Trading fees, funding, and liquidation risk"},
    {"id": "src-avant", "publisher": "Avant Protocol", "url": "https://www.avantprotocol.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Delta-neutral yield tokens (avUSD, savUSD, avETH); no governance token", "limits": "Cooldown period when unstaking savUSD"},
    {"id": "src-loopscale", "publisher": "Loopscale", "url": "https://loopscale-docs.mintlify.app/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Integrated under Formation ecosystem using live ORCA token", "limits": "Excluded from independent pre-token candidates"},
    {"id": "src-defillama-ipor", "publisher": "IPOR Protocol", "url": "https://docs.ipor.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "IPOR Fusion is a vault product of IPOR Protocol (live IPOR token)", "limits": "Excluded as existing-token product"},
    {"id": "src-circle", "publisher": "Circle", "url": "https://developers.circle.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "USDC cross-chain gateway and wrapped USDCx infrastructure", "limits": "Stablecoin issuer infrastructure, not a pre-token DeFi protocol"},
    {"id": "src-stellar", "publisher": "Stellar Development Foundation", "url": "https://developers.stellar.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Enshrined Stellar AMM/DEX and ecosystem hub tied to native XLM", "limits": "L1 chain-native primitives"},
    {"id": "src-xrpl", "publisher": "XRP Ledger", "url": "https://xrpl.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Enshrined XRPL decentralized exchange tied to native XRP", "limits": "L1 chain-native primitive"},
    {"id": "src-ondo", "publisher": "Ondo Finance", "url": "https://docs.ondo.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Flux Finance is governed by Ondo DAO (live ONDO token)", "limits": "Excluded as existing-token product"},
    {"id": "src-centrifuge", "publisher": "Centrifuge / Anemoy", "url": "https://docs.centrifuge.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Anemoy operates RWA pools on Centrifuge (live CFG token)", "limits": "Excluded as existing-token ecosystem manager"},
    {"id": "src-apex", "publisher": "ApeX Protocol", "url": "https://apex-pro.gitbook.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "ApeX Omni uses live APEX governance token", "limits": "Excluded as existing-token product"},
    {"id": "src-bouncebit", "publisher": "BounceBit", "url": "https://docs.bouncebit.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "BounceBit Prime is a product of BounceBit (live BB token)", "limits": "Excluded as existing-token product"},
    {"id": "src-pendle", "publisher": "Pendle / Boros", "url": "https://docs.pendle.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Boros is Pendle's funding-rate venue (live PENDLE token)", "limits": "Excluded as existing-token product"},
    {"id": "src-bucket", "publisher": "Bucket Protocol", "url": "https://docs.bucketprotocol.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Bucket Protocol CDP on Sui has live BUT token", "limits": "Excluded as existing-token product"},
    {"id": "src-xion", "publisher": "XION", "url": "https://docs.burnt.com/", "access_date": "2026-12-01", "evidence_date": None, "claim": "XION L1 network has live native XION token", "limits": "Excluded as chain-native token"},
    {"id": "src-icp", "publisher": "DFINITY / ICP", "url": "https://internetcomputer.org/docs", "access_date": "2026-12-01", "evidence_date": None, "claim": "Chain Fusion is native ICP cross-chain BTC protocol (live ICP token)", "limits": "Excluded as chain-native feature"},
    {"id": "src-rif", "publisher": "Rootstock / RIF", "url": "https://dev.rootstock.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "RIF on Chain uses live RIF token on Rootstock", "limits": "Excluded as existing-token product"},
    {"id": "src-bitlayer", "publisher": "Bitlayer", "url": "https://docs.bitlayer.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Bitlayer YBTC family belongs to Bitlayer (BTR token)", "limits": "Excluded as existing-token product"},
    {"id": "src-project0", "publisher": "Project 0", "url": "https://project0.fi/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Solana DeFi prime brokerage unified margin account", "limits": "Margin liquidation risk"},
    {"id": "src-exponent", "publisher": "Exponent Finance", "url": "https://exponent.fi/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Solana fixed-yield and yield-trading protocol", "limits": "Maturity duration and YT decay risk"},
    {"id": "src-makina", "publisher": "Makina Finance", "url": "https://makina.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Structured DeFi yield middleware operated by curated managers", "limits": "Manager and underlying venue risk"},
    {"id": "src-aegis", "publisher": "Aegis", "url": "https://aegis.im/", "access_date": "2026-12-01", "evidence_date": None, "claim": "BTC-backed delta-neutral YUSD stablecoin", "limits": "Negative funding and custody risk"},
    {"id": "src-felix", "publisher": "Felix Protocol", "url": "https://usefelix.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "HyperEVM CDP (feUSD) and Vanilla Markets vaults", "limits": "Liquidation and peg risk"},
    {"id": "src-decibel", "publisher": "Decibel", "url": "https://decibel.trade/", "access_date": "2026-12-01", "evidence_date": None, "claim": "On-chain perpetuals/spot orderbook on Aptos", "limits": "Trading and margin risk"},
    {"id": "src-lulo", "publisher": "Lulo", "url": "https://lulo.fi/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Solana automated stablecoin lending router", "limits": "Underlying lending protocol smart-contract risk"},
    {"id": "src-d2", "publisher": "D2 Finance / Neutral Trade", "url": "https://gitbook.d2.finance/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Multi-strategy options/quant vaults on Arbitrum/Hyperliquid/Solana", "limits": "Epoch lockups and directional/basis strategy risk"},
    {"id": "src-hyperbeat", "publisher": "Hyperbeat", "url": "https://docs.hyperbeat.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Hyperliquid yield vaults and meta-yield infrastructure", "limits": "Vault redemption queue and HyperEVM risk"},
    {"id": "src-perena", "publisher": "Perena", "url": "https://app.perena.org/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Solana USD* stablecoin liquidity pools and vaults", "limits": "Pool depeg and stablecoin basket risk"},
    {"id": "src-reya", "publisher": "Reya Network", "url": "https://docs.reya.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Trading ZK-rollup perpetual DEX with passive liquidity pool", "limits": "LP counterparty PnL risk"},
    {"id": "src-vesu", "publisher": "Vesu", "url": "https://docs.vesu.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Modular Cairo lending protocol on Starknet", "limits": "Utilization and bad-debt risk"},
    {"id": "src-syncswap", "publisher": "SyncSwap", "url": "https://syncswap.gitbook.io/", "access_date": "2026-12-01", "evidence_date": None, "claim": "DEX and liquidity pools on zkSync Era and Linea", "limits": "Impermanent loss on volatile pairs"},
    {"id": "src-predictfun", "publisher": "Predict.fun", "url": "https://docs.predict.fun/", "access_date": "2026-12-01", "evidence_date": None, "claim": "BNB Chain yield-bearing prediction market via Venus", "limits": "Binary event outcome loss"},
    {"id": "src-arcus", "publisher": "Arcus Perps", "url": "https://arcus.xyz/", "access_date": "2026-12-01", "evidence_date": None, "claim": "Self-custodial perpetual DEX on Robinhood Chain", "limits": "Trading, margin, and newer-chain liquidity risk"},
]


def main() -> None:
    raw_bytes = SNAP_PATH.read_bytes()
    snap_sha256 = hashlib.sha256(raw_bytes).hexdigest()
    snap = json.loads(raw_bytes.decode("utf-8"))
    prots = snap["protocols"]
    wl_set = set(snap["watchlist"])
    floor_usd = snap["floor_usd"]

    classification = []
    state_counts = collections.Counter()
    rule_counts = collections.Counter()
    null_counts = collections.Counter()
    cat_counts = collections.Counter()
    gecko_seen = collections.Counter()
    symbol_seen = collections.Counter()

    for p in prots:
        for k, v in p.items():
            if v is None or (isinstance(v, list) and len(v) == 0):
                null_counts[k] += 1
        cat_counts[p["category"] or "(null)"] += 1
        if p["gecko_id"]:
            gecko_seen[p["gecko_id"]] += 1
        if p["symbol"]:
            symbol_seen[p["symbol"]] += 1

        slug = p["slug"]
        has_token_marker = (p["gecko_id"] is not None) or (p["symbol"] is not None)
        is_wl = slug in wl_set
        family_id = PRETOKEN_FAMILY_MAP.get(slug, p["gecko_id"] or slug)

        entity_meta = ENTITY_FLAGS.get(slug, {})
        if not entity_meta and p["category"] == "Risk Curators" and not has_token_marker:
            entity_meta = {
                "flag": "institutional_curator",
                "ambiguity": False,
                "note": "DeFi risk curator; TVL overlaps underlying host lending markets (do not sum across hosts).",
                "sources": ["src-morpho"],
            }

        if is_wl:
            state = "ranked_watchlist"
            rule_id = "WL_REQUIRED"
            reason = "Required house watchlist protocol (TVL >= $50M, no token markers, passed upstream parentProtocol filter)."
            sources = entity_meta.get("sources", ["src-snapshot"])
        elif has_token_marker:
            if p["mcap_usd"] is not None and p["mcap_usd"] > 0 and p["tvl_usd"] > 0 and p["gecko_id"] is not None:
                if p["category"] in EXCL_CATEGORIES:
                    state = "token_other"
                    rule_id = f"PEER_EXCL_CAT_{p['category'].upper().replace(' ', '_')}"
                    reason = f"Token trades ({p['symbol']}), excluded from valuation peer fit because category '{p['category']}' is outside independent DeFi protocol scope."
                    sources = ["src-snapshot"]
                elif slug in NON_COMP_RECEIPT_OR_CHAIN_PEERS:
                    r_id, r_msg, r_src = NON_COMP_RECEIPT_OR_CHAIN_PEERS[slug]
                    state = "token_other"
                    rule_id = r_id
                    reason = r_msg
                    sources = [r_src]
                else:
                    state = "peer_priced"
                    rule_id = "PEER_ELIGIBLE"
                    reason = f"Independent token-recorded DeFi protocol with positive snapshot mcap (${p['mcap_usd']:,}) and TVL (${p['tvl_usd']:,})."
                    sources = ["src-snapshot"]
            else:
                state = "token_other"
                rule_id = "TOKEN_UNPRICED"
                reason = "Records token marker (gecko_id or symbol) but lacks positive snapshot mcap_usd."
                sources = ["src-snapshot"]
        else:
            # Missing both gecko_id and symbol, not on watchlist
            if p["category"] in EXCL_CATEGORIES:
                state = "excluded_non_token"
                rule_id = f"EXCL_CAT_{p['category'].upper().replace(' ', '_')}"
                reason = f"Excluded by house category rule ({p['category']}): exchange custody, bridge, or staked-token derivative."
                sources = ["src-snapshot"]
            elif VERSIONED_RE.search(p["name"]):
                state = "excluded_non_token"
                rule_id = "EXCL_VERSIONED"
                reason = "Excluded by version marker rule (release variant of another protocol)."
                sources = ["src-snapshot"]
            elif WRAPPED_RE.search(p["name"]):
                state = "excluded_non_token"
                rule_id = "EXCL_WRAPPED_STAKED_NAME"
                reason = "Excluded by wrapped/staked/staking product-name rule."
                sources = ["src-snapshot"]
            elif EXCH_PREFIX_RE.search(p["name"]):
                state = "excluded_non_token"
                rule_id = "EXCL_EXCHANGE_PREFIX"
                reason = "Excluded by exchange-prefix rule."
                sources = ["src-snapshot"]
            elif slug in VERIFIED_TOKEN_OR_NATIVE_EXCLUSIONS:
                r_id, fam, r_msg, r_srcs = VERIFIED_TOKEN_OR_NATIVE_EXCLUSIONS[slug]
                state = "excluded_non_token"
                rule_id = r_id
                family_id = fam
                reason = r_msg
                sources = r_srcs
            else:
                state = "ranked_additional"
                rule_id = "CAND_ABOVE_FLOOR_CLEAN" if p["tvl_usd"] >= floor_usd else "CAND_BELOW_FLOOR_CLEAN"
                reason = (
                    "Above-$50M clean pre-token candidate (omitted from watchlist by upstream parentProtocol, verified independent/pre-token)."
                    if p["tvl_usd"] >= floor_usd
                    else "Below-$50M early pre-token candidate with no token markers and passed exclusion rules."
                )
                sources = entity_meta.get("sources", ["src-snapshot"])

        state_counts[state] += 1
        rule_counts[rule_id] += 1
        classification.append({
            "slug": slug,
            "name": p["name"],
            "category": p["category"],
            "tvl_usd": p["tvl_usd"],
            "mcap_usd": p["mcap_usd"],
            "listed_at": p["listed_at"],
            "change_7d": p["change_7d"],
            "gecko_id": p["gecko_id"],
            "symbol": p["symbol"],
            "watchlist": is_wl,
            "primary_state": state,
            "rule_id": rule_id,
            "family_id": family_id,
            "status_flag": entity_meta.get("flag", "clean"),
            "ambiguity": bool(entity_meta.get("ambiguity", False)),
            "entity_note": entity_meta.get("note", None),
            "reason": reason,
            "source_ids": sources,
        })

    assert sum(state_counts.values()) == len(prots) == 758, "Census reconciliation failed!"
    assert state_counts["ranked_watchlist"] == 40, "Watchlist coverage mismatch!"
    total_ranked = state_counts["ranked_watchlist"] + state_counts["ranked_additional"]
    assert 100 <= total_ranked <= 4000, f"Board size {total_ranked} outside [100, 4000]"

    audit = {
        "snapshot_sha256": snap_sha256,
        "as_of": snap["as_of"],
        "source": snap["source"],
        "floor_usd": floor_usd,
        "total_protocols": len(prots),
        "unique_slugs": len({p["slug"] for p in prots}),
        "watchlist_count": len(wl_set),
        "watchlist_covered": state_counts["ranked_watchlist"],
        "null_or_empty_counts": dict(sorted(null_counts.items())),
        "duplicate_gecko_ids": {k: v for k, v in gecko_seen.items() if v > 1},
        "duplicate_symbols_count": sum(1 for v in symbol_seen.values() if v > 1),
        "census_totals": dict(state_counts),
        "ranked_total": total_ranked,
        "peer_priced_total": state_counts["peer_priced"],
        "rule_breakdown": dict(sorted(rule_counts.items())),
        "category_distribution": dict(sorted(cat_counts.items(), key=lambda kv: (-kv[1], kv[0]))),
        "tvl_overlap_warning": "Risk Curators and Onchain Capital Allocators deploy capital into host protocols (e.g., Morpho, Aave). Never sum curator TVLs with host TVLs as unique ecosystem capital.",
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "snapshot-audit.json").write_text(json.dumps(audit, separators=(",", ":")) + "\n", encoding="utf-8")
    (DATA_DIR / "classification.json").write_text(json.dumps(classification, separators=(",", ":")) + "\n", encoding="utf-8")
    (DATA_DIR / "sources.json").write_text(json.dumps(SOURCES, separators=(",", ":")) + "\n", encoding="utf-8")

    print("=== M1 CENSUS SUMMARY ===")
    print(f"Total protocols: {len(prots)} (reconciled sum={sum(state_counts.values())})")
    for st in ("ranked_watchlist", "ranked_additional", "peer_priced", "token_other", "excluded_non_token"):
        print(f"  {st:22s}: {state_counts[st]}")
    print(f"Total ranked board rows: {total_ranked}")
    print(f"Eligible independent valuation peers: {state_counts['peer_priced']}")
    print("Rule breakdown (exclusions & peer filters):")
    for k, v in sorted(rule_counts.items()):
        print(f"  {k:34s}: {v}")


if __name__ == "__main__":
    main()
