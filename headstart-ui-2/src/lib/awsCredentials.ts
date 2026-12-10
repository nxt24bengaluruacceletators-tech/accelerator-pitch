import {
  CognitoIdentityClient,
  GetCredentialsForIdentityCommand,
  GetIdCommand,
} from '@aws-sdk/client-cognito-identity'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { IDENTITY_POOL_ID, REGION, USER_POOL_PROVIDER } from '../config'

interface ResolvedIdentity {
  ddb: DynamoDBClient
  identityId: string
}

let cache: { forToken: string; identity: ResolvedIdentity } | null = null

/**
 * Exchanges the Cognito User Pool ID token for temporary AWS credentials via
 * the Identity Pool, using the low-level GetId/GetCredentialsForIdentity
 * calls directly (not the fromCognitoIdentityPool() credential provider).
 * The DynamoDB row-isolation policy checks `dynamodb:LeadingKeys` against
 * `cognito-identity.amazonaws.com:sub`, which is the Identity Pool's
 * IdentityId — not the User Pool JWT's `sub` claim. The higher-level helper
 * hides the IdentityId, so callers end up writing items under the wrong
 * partition key and every DynamoDB call fails as an implicit AccessDenied.
 */
export async function resolveIdentity(idToken: string): Promise<ResolvedIdentity> {
  if (cache && cache.forToken === idToken) return cache.identity

  const client = new CognitoIdentityClient({ region: REGION })
  const logins = { [USER_POOL_PROVIDER]: idToken }

  const { IdentityId } = await client.send(
    new GetIdCommand({ IdentityPoolId: IDENTITY_POOL_ID, Logins: logins }),
  )
  if (!IdentityId) throw new Error('Identity Pool did not return an IdentityId')

  const { Credentials } = await client.send(
    new GetCredentialsForIdentityCommand({ IdentityId, Logins: logins }),
  )
  if (!Credentials?.AccessKeyId || !Credentials.SecretKey || !Credentials.SessionToken) {
    throw new Error('Identity Pool did not return usable credentials')
  }

  const ddb = new DynamoDBClient({
    region: REGION,
    credentials: {
      accessKeyId: Credentials.AccessKeyId,
      secretAccessKey: Credentials.SecretKey,
      sessionToken: Credentials.SessionToken,
      expiration: Credentials.Expiration,
    },
  })

  const identity = { ddb, identityId: IdentityId }
  cache = { forToken: idToken, identity }
  return identity
}
