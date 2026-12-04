// 诊断：PublicResolverV2 写记录为什么 revert。只读 + 模拟，不发交易。
import {
  ADDR, PARENT, clients, log, namehash, resolverAbi,
} from './lib.mjs';

const { publicClient, wallet, account } = await clients();
const node = namehash(PARENT);
log('node:', node);

const canModify = await publicClient.readContract({
  address: ADDR.PublicResolverV2, abi: resolverAbi, functionName: 'canModifyName',
  args: [node, account.address],
}).catch((e) => 'ERR ' + String(e?.message || e).slice(0, 200));
log('canModifyName(parent, wallet):', canModify);

const approved = await publicClient.readContract({
  address: ADDR.PublicResolverV2, abi: resolverAbi, functionName: 'isApprovedFor',
  args: [account.address, node, account.address],
}).catch((e) => 'ERR ' + String(e?.message || e).slice(0, 200));
log('isApprovedFor(wallet, parent, wallet):', approved);

const curAddr = await publicClient.readContract({
  address: ADDR.PublicResolverV2, abi: resolverAbi, functionName: 'addr',
  args: [node],
}).catch((e) => 'ERR ' + String(e?.message || e).slice(0, 200));
log('current addr(parent):', curAddr);

for (const [fn, args] of [
  ['setAddr', [node, account.address]],
  ['setText', [node, 'agent-context', '{}']],
]) {
  try {
    await publicClient.simulateContract({
      address: ADDR.PublicResolverV2, abi: resolverAbi, functionName: fn, args, account: wallet.account,
    });
    log(`SIM ${fn}: OK`);
  } catch (e) {
    log(`SIM ${fn}: REVERT:`, String(e?.message || e).slice(0, 500));
    // 打印 viem 的 revert 原因细节
    const cause = e?.cause || e;
    if (cause?.data) log('  revert data:', JSON.stringify(cause.data).slice(0, 500));
  }
}
