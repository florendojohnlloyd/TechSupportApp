// The web copy the portal serves under /fse is built with WEB_BASE_URL=/fse (see docs/SETUP.md). Only then:
// phone builds and OTA updates keep app.json exactly as it is.
module.exports = ({ config }) => (process.env.WEB_BASE_URL
  ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE_URL } }
  : config);
