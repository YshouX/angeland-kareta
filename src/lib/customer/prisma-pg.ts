import { PrismaPg } from '@prisma/adapter-pg'

export class SerializedPrismaPg extends PrismaPg {
  override async connect() {
    const adapter = await super.connect()
    const startTransaction = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async isolationLevel => {
      const transaction = await startTransaction(isolationLevel)
      let tail = Promise.resolve()

      // Prisma 7 can dispatch relation reads together on one transaction client.
      // Keep this queue until the PostgreSQL adapter serializes them itself.
      function enqueue<T>(operation: () => Promise<T>) {
        const result = tail.then(operation)
        tail = result.then(() => undefined, () => undefined)
        return result
      }

      const queryRaw = transaction.queryRaw.bind(transaction)
      const executeRaw = transaction.executeRaw.bind(transaction)
      const commit = transaction.commit.bind(transaction)
      const rollback = transaction.rollback.bind(transaction)
      transaction.queryRaw = query => enqueue(() => queryRaw(query))
      transaction.executeRaw = query => enqueue(() => executeRaw(query))
      transaction.commit = () => enqueue(commit)
      transaction.rollback = () => enqueue(rollback)
      // The adapter's savepoint methods already call the wrapped executeRaw.
      return transaction
    }
    return adapter
  }
}
