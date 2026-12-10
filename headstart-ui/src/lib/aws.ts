import { CognitoIdentityClient, GetIdCommand, GetCredentialsForIdentityCommand } from '@aws-sdk/client-cognito-identity'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { IDENTITY_POOL_ID, REGION, USER_POOL_PROVIDER } from '../config'

interface Resolved {
  ddb: DynamoDBClient
  identityId: string
}

let cached: Resolved | null = null
let cachedForToken: string | null = null

/**
 * Resolves AWS credentials via the Cognito Identity Pool AND returns the
 * resulting IdentityId. We need the raw IdentityId (not just working
 * credentials) because the DynamoDB row-isolation IAM policy checks
 * `dynamodb:LeadingKeys` against `cognito-identity.amazonaws.com:sub`, which
 * resolves to this Identity Pool identity ID — a different value from the
 * Cognito *User Pool* JWT's `sub` claim. Using the wrong one causes every
 * DynamoDB call to fail with an implicit-deny AccessDenied, since the
 * partition key written by the app never matches what IAM checks against.
 * `fromCognitoIdentityPool()` hides the IdentityId, so we call the two
 * lower-level Cognito Identity APIs directly instead.
 */
export async function resolveAws(idToken: string): Promise<Resolved> {
  if (cached && cachedForToken === idToken) return cached

  const client = new CognitoIdentityClient({ region: REGION })
  const logins = { [USER_POOL_PROVIDER]: idToken }

  const { IdentityId } = await client.send(new GetIdCommand({ IdentityPoolId: IDENTITY_POOL_ID, Logins: logins }))
  if (!IdentityId) throw new Error('Cognito Identity Pool did not return an IdentityId')

  const { Credentials } = await client.send(
    new GetCredentialsForIdentityCommand({ IdentityId, Logins: logins }),
  )
  if (!Credentials?.AccessKeyId || !Credentials.SecretKey || !Credentials.SessionToken) {
    throw new Error('Cognito Identity Pool did not return usable credentials')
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

  cached = { ddb, identityId: IdentityId }
  cachedForToken = idToken
  return cached
}
