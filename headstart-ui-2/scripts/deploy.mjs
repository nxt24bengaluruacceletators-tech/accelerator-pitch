#!/usr/bin/env node
// Builds the SPA and syncs it to the S3/CloudFront stack provisioned by infra/.
// Usage: npm run deploy  (run `cdk deploy` inside infra/ at least once first)
import { execSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const run = (cmd, cwd = root) => execSync(cmd, { stdio: 'inherit', cwd })

function readStackOutputs() {
  const outFile = path.join(root, 'infra', 'cdk.out', 'HeadstartUi2Stack.outputs.json')
  if (!existsSync(outFile)) {
    console.error(
      'No CDK outputs found. Run the stack deploy first:\n  cd infra && npm install && npx cdk bootstrap && npx cdk deploy --outputs-file cdk.out/HeadstartUi2Stack.outputs.json',
    )
    process.exit(1)
  }
  const outputs = JSON.parse(readFileSync(outFile, 'utf8')).HeadstartUi2Stack
  return { bucket: outputs.BucketName, distributionId: outputs.DistributionId, url: outputs.SiteUrl }
}

console.log('Building SPA…')
run('npm run build')

const { bucket, distributionId, url } = readStackOutputs()

console.log(`Syncing dist/ to s3://${bucket} …`)
run(`aws s3 sync dist/ s3://${bucket} --delete`)

console.log(`Invalidating CloudFront distribution ${distributionId} …`)
run(`aws cloudfront create-invalidation --distribution-id ${distributionId} --paths "/*"`)

console.log(`\nDeployed: ${url}`)
