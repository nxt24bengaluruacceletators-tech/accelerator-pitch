#!/usr/bin/env node
import { App } from 'aws-cdk-lib'
import { HeadstartUi2Stack } from '../lib/headstart-ui-2-stack'

const app = new App()

new HeadstartUi2Stack(app, 'HeadstartUi2Stack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
  description: 'Static hosting (S3 + CloudFront) for the Headstart UI V2 SPA',
})
