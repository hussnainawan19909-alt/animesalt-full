/**
 * Netlify Function adapter for the Anime Salt backend.
 * Existing Express API stays under backend/ and is reused as-is.
 */
const serverless = require('serverless-http')
const app = require('../../backend/server.js')

exports.handler = serverless(app)
