// 阶段 A：MockUSDC 自铸 → approve → commit → 等 70s → 注册 dreamscape-agents.eth（1 年）
// 用法：node stage-a-register.mjs
import {
  ADDR, ZERO, ZERO32, LABEL, DURATION, clients, balance, sendTx, log, txLink,
  saveState, loadState, registrarAbi, mockUsdcAbi, randomSecret, sleep,
} from './lib.mjs';

const { publicClient, wallet, account } = await clients();
log('wallet:', account.address);
const bal = await balance(publicClient, account.address);
if (bal < 40_000_000_000_000_000n) throw new Error('余额不足 0.04 ETH，停止');

// 1. MockUSDC 自铸 100
await sendTx(publicClient, wallet, {
  address: ADDR.MockUSDC, abi: mockUsdcAbi, functionName: 'mint',
  args: [account.address, 100_000000n], label: 'MockUSDC mint 100',
});

// 2. 查价并 approve（价格 8.000021，批 10）
const [base, premium] = await publicClient.readContract({
  address: ADDR.ETHRegistrar, abi: registrarAbi, functionName: 'getRegisterPrice',
  args: [LABEL, DURATION, ADDR.MockUSDC],
});
const price = base + premium;
log('register price MockUSDC:', price.toString(), '=', (Number(price) / 1e6).toFixed(6), 'USDC');
await sendTx(publicClient, wallet, {
  address: ADDR.MockUSDC, abi: mockUsdcAbi, functionName: 'approve',
  args: [ADDR.ETHRegistrar, 10_000000n], label: 'MockUSDC approve registrar 10',
});

// 3. commit（secret 只存 /tmp，不进仓库、不进报告）
const secret = randomSecret();
const commitment = await publicClient.readContract({
  address: ADDR.ETHRegistrar, abi: registrarAbi, functionName: 'makeCommitment',
  args: [LABEL, account.address, secret, ZERO, ADDR.PublicResolverV2, DURATION, ZERO32],
});
log('commitment:', commitment);
saveState({ secret, label: LABEL, owner: account.address, resolver: ADDR.PublicResolverV2, price: price.toString(), commitment });
await sendTx(publicClient, wallet, {
  address: ADDR.ETHRegistrar, abi: registrarAbi, functionName: 'commit',
  args: [commitment], label: 'commit',
});

// 4. 等 70 秒（MIN_COMMITMENT_AGE=60）
log('waiting 70s for MIN_COMMITMENT_AGE...');
await sleep(70_000);

// 5. register
const { hash, receipt } = await sendTx(publicClient, wallet, {
  address: ADDR.ETHRegistrar, abi: registrarAbi, functionName: 'register',
  args: [LABEL, account.address, secret, ZERO, ADDR.PublicResolverV2, DURATION, ADDR.MockUSDC, ZERO32],
  label: 'register dreamscape-agents.eth',
});
saveState({ parentTx: hash });

// 6. 验证：不可再注册、resolver 已配、状态 REGISTERED
const avail = await publicClient.readContract({
  address: ADDR.ETHRegistrar, abi: registrarAbi, functionName: 'isAvailable', args: [LABEL],
});
log('isAvailable after register (expect false):', avail);
const resolver = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: (await import('./lib.mjs')).registryAbi,
  functionName: 'getResolver', args: [LABEL],
});
log('getResolver(dreamscape-agents) =', resolver, '(expect PublicResolverV2', ADDR.PublicResolverV2 + ')');
const subreg = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: (await import('./lib.mjs')).registryAbi,
  functionName: 'getSubregistry', args: [LABEL],
});
log('getSubregistry(dreamscape-agents) =', subreg, '(0x0 = 需部署 UserRegistry proxy)');
const expiry = await publicClient.readContract({
  address: ADDR.ETHRegistry, abi: (await import('./lib.mjs')).registryAbi,
  functionName: 'findExpiry', args: [LABEL],
});
log('parent expiry:', expiry.toString(), new Date(Number(expiry) * 1000).toISOString());
saveState({ parentExpiry: expiry.toString(), parentResolver: resolver, parentSubregistry: subreg });
await balance(publicClient, account.address);
log('STAGE A DONE. parentTx:', txLink(hash));
