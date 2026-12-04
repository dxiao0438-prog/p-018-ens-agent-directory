// 阶段 B：部署 UserRegistry proxy → 设为父名 subregistry → 签发 3 子名 → 写父名与子名记录
// 用法：node stage-b-subnames.mjs
import {
  ADDR, ZERO, PARENT, AGENTS, ERC7930, ENDPOINT_URL, ALL_ROLES,
  clients, balance, sendTx, log, txLink, saveState, loadState,
  registryAbi, resolverAbi, verifiableFactoryAbi,
  keccak256, toHex, namehash, encodeFunctionData, encodeAbiParameters, hexToBytes,
} from './lib.mjs';

const st = loadState();
if (!st.parentExpiry) throw new Error('state 里没有 parentExpiry，先跑阶段 A');
const { publicClient, wallet, account } = await clients();
log('wallet:', account.address);
await balance(publicClient, account.address);

const parentNode = namehash(PARENT);
const parentLabelhash = BigInt(keccak256(toHex('dreamscape-agents')));
const parentExpiry = BigInt(st.parentExpiry);

// 1. 部署 UserRegistry proxy（若父名已有 subregistry 则跳过）
let subreg = st.parentSubregistry;
if (!subreg || subreg === ZERO) {
  const salt = BigInt(keccak256(encodeAbiParameters(
    [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }],
    [keccak256(toHex('UserRegistry')), parentNode, 0n],
  )));
  const registryInitAbi = (await import('viem')).parseAbi([
    'function initialize((address account, uint256 roleBitmap)[] grants)',
  ]);
  const initData = encodeFunctionData({
    abi: registryInitAbi, functionName: 'initialize',
    args: [[{ account: account.address, roleBitmap: ALL_ROLES }]],
  });
  const { hash, receipt } = await sendTx(publicClient, wallet, {
    address: ADDR.VerifiableFactory, abi: verifiableFactoryAbi, functionName: 'deployProxy',
    args: [ADDR.UserRegistryImpl, salt, initData], label: 'deployProxy UserRegistry',
  });
  const logs = (await import('viem')).parseEventLogs({
    abi: verifiableFactoryAbi, eventName: 'ProxyDeployed', logs: receipt.logs,
  });
  subreg = logs[0].args.proxyAddress;
  log('UserRegistry proxy deployed:', subreg);
  saveState({ subregistryTx: hash, subregistry: subreg });
} else {
  log('subregistry already set:', subreg);
}

// 2. setSubregistry（父 registry 上）
await sendTx(publicClient, wallet, {
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'setSubregistry',
  args: [parentLabelhash, subreg], label: 'setSubregistry dreamscape-agents',
});

// 3. setParent（新 registry 的规范父指针：ETHRegistry + 'dreamscape-agents'）
await sendTx(publicClient, wallet, {
  address: subreg, abi: registryAbi, functionName: 'setParent',
  args: [ADDR.ETHRegistry, 'dreamscape-agents'], label: 'setParent on subregistry',
});
const checkSub = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: registryAbi, functionName: 'getSubregistry', args: ['dreamscape-agents'],
});
log('getSubregistry now =', checkSub, checkSub.toLowerCase() === subreg.toLowerCase() ? 'OK' : 'MISMATCH');

// 4. 签发 3 个子名
const subTxs = {};
for (const agent of AGENTS) {
  const { hash } = await sendTx(publicClient, wallet, {
    address: subreg, abi: registryAbi, functionName: 'register',
    args: [agent.label, account.address, ZERO, ADDR.PublicResolverV2, ALL_ROLES, parentExpiry],
    label: `register subname ${agent.label}.${PARENT}`,
  });
  subTxs[agent.label] = hash;
}
saveState({ subnameTxs: subTxs, subregistry: subreg });

// 5. 父名记录：setAddr + agent-context（multicall 一笔）
const fleetCtx = JSON.stringify({
  name: PARENT,
  capabilities: ['fleet', 'directory', 'spawn'],
  chains: ['sepolia'],
  description: 'Agent fleet namespace for the P-018 ENS Agent Directory (ETHGlobal Agentic Markets). Spawn agent subnames under this name; each agent publishes its MCP endpoint and ERC-8004 registration on-chain.',
  agents: AGENTS.map((a) => `${a.label}.${PARENT}`),
});
const { agentContext } = await import('./lib.mjs');
const parentCalls = [
  encodeFunctionData({ abi: resolverAbi, functionName: 'setAddr', args: [parentNode, account.address] }),
  encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [parentNode, 'agent-context', fleetCtx] }),
];
await sendTx(publicClient, wallet, {
  address: ADDR.PublicResolverV2, abi: resolverAbi, functionName: 'multicall',
  args: [parentCalls], label: 'parent records multicall (addr+context)',
});

// 6. 每子名记录 batch（multicall 一笔 / 子名）
for (const agent of AGENTS) {
  const name = `${agent.label}.${PARENT}`;
  const node = namehash(name);
  const calls = [
    encodeFunctionData({ abi: resolverAbi, functionName: 'setAddr', args: [node, account.address] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, 'agent-context', agentContext(agent)] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, 'agent-endpoint[mcp]', ENDPOINT_URL] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, 'agent-endpoint', ENDPOINT_URL] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, 'payment-preference', `${ERC7930.mockUsdcSepolia},${ERC7930.ethSepolia}`] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, 'payment-asset', 'MockUSDC'] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, 'payment-chain', 'sepolia'] }),
    encodeFunctionData({ abi: resolverAbi, functionName: 'setData', args: [node, `account[${ERC7930.ethSepolia}][0]`, hexToBytes(account.address)] }),
  ];
  const { hash } = await sendTx(publicClient, wallet, {
    address: ADDR.PublicResolverV2, abi: resolverAbi, functionName: 'multicall',
    args: [calls], label: `records multicall ${name}`,
  });
  saveState({ [`recordsTx_${agent.label}`]: hash });
}

// 7. 验证：Universal Resolver 实读（与前端同一 viem 调用）
for (const name of [PARENT, ...AGENTS.map((a) => `${a.label}.${PARENT}`)]) {
  const addr = await publicClient.getEnsAddress({ name });
  const ctx = await publicClient.getEnsText({ name, key: 'agent-context' });
  const ep = await publicClient.getEnsText({ name, key: 'agent-endpoint' });
  log(`VERIFY ${name}: address=${addr} endpoint=${ep} context_len=${ctx ? ctx.length : null}`);
}
await balance(publicClient, account.address);
log('STAGE B DONE. subregistry:', subreg);
