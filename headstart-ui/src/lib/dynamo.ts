import {
  PutItemCommand,
  QueryCommand,
  type DynamoDBClient,
} from '@aws-sdk/client-dynamodb'
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb'
import { DDB_TABLE } from '../config'
import type { ActivityEntry, PackRecord } from '../types'

function userPk(sub: string): string {
  return `USER#${sub}`
}

export async function savePack(ddb: DynamoDBClient, sub: string, record: PackRecord): Promise<void> {
  await ddb.send(
    new PutItemCommand({
      TableName: DDB_TABLE,
      Item: marshall(
        { pk: userPk(sub), sk: `PACK#${record.packId}`, ...record },
        { removeUndefinedValues: true },
      ),
    }),
  )
}

export async function listPacks(ddb: DynamoDBClient, sub: string): Promise<PackRecord[]> {
  const resp = await ddb.send(
    new QueryCommand({
      TableName: DDB_TABLE,
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: marshall({ ':pk': userPk(sub), ':prefix': 'PACK#' }),
    }),
  )
  const items = (resp.Items ?? []).map((i) => unmarshall(i) as PackRecord & { pk: string; sk: string })
  items.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  return items
}

export async function getPack(ddb: DynamoDBClient, sub: string, packId: string): Promise<PackRecord | null> {
  const packs = await listPacks(ddb, sub)
  return packs.find((p) => p.packId === packId) ?? null
}

export async function logActivity(
  ddb: DynamoDBClient,
  sub: string,
  action: string,
  detail: string,
  packId: string | null = null,
): Promise<void> {
  const at = new Date().toISOString()
  const entry: ActivityEntry = {
    sk: `ACTIVITY#${at}#${crypto.randomUUID().slice(0, 8)}`,
    action,
    packId,
    detail,
    at,
  }
  await ddb.send(
    new PutItemCommand({
      TableName: DDB_TABLE,
      Item: marshall({ pk: userPk(sub), ...entry }, { removeUndefinedValues: true }),
    }),
  )
}

export async function listActivity(ddb: DynamoDBClient, sub: string, limit = 50): Promise<ActivityEntry[]> {
  const resp = await ddb.send(
    new QueryCommand({
      TableName: DDB_TABLE,
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: marshall({ ':pk': userPk(sub), ':prefix': 'ACTIVITY#' }),
      ScanIndexForward: false,
      Limit: limit,
    }),
  )
  return (resp.Items ?? []).map((i) => unmarshall(i) as ActivityEntry)
}
