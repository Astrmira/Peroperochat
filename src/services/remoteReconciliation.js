// 失败属于某一笔操作时继续处理其余回执；连接失效则停止领取新任务。
export async function reconcileRequestBatch(candidates, reconcile, assertActive, connectionBlocked) {
  let next = 0, connectionError = null
  const requestErrors = new Map()
  async function run() {
    while (!connectionError && next < candidates.length) {
      assertActive()
      const item = candidates[next++]
      try {
        await reconcile(item.requestId)
      } catch (error) {
        assertActive()
        if (connectionBlocked(error)) connectionError ||= error
        else requestErrors.set(item.requestId, error)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, candidates.length) }, run))
  return { connectionError, requestErrors }
}
