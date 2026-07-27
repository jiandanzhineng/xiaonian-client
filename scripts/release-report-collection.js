const assert = require('assert');
const { loadStagedDeliveryReport } = require('./red-team-offline-evidence');

function collectStagedDeliveryReports({ reportDir, reportNames, root, runId, platform = process.platform }) {
  assert.ok(Array.isArray(reportNames) && reportNames.length > 0, 'release report collection is empty');
  const reports = new Map();
  for (const reportName of reportNames) {
    assert.ok(!reports.has(reportName), `duplicate staged release report: ${reportName}`);
    const report = loadStagedDeliveryReport({ reportDir, reportName, root, runId, platform });
    reports.set(reportName, report);
  }
  return reports;
}

module.exports = { collectStagedDeliveryReports };
