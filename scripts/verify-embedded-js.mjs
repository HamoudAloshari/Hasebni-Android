import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync('www/index.html', 'utf8');
const encoded = [...html.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)].map(match => match[1]);
if (encoded.length < 20) {
  throw new Error(`Expected at least 20 embedded V7.5 code layers, found ${encoded.length}.`);
}

const layers = encoded.map((value, index) => {
  const source = Buffer.from(value, 'base64').toString('utf8');
  try {
    // Compile only: do not execute app startup code or mutate user data.
    new vm.Script(source, { filename: `hasebni-v75-layer-${index}.js` });
  } catch (error) {
    throw new Error(`Embedded JavaScript layer ${index} has a syntax error: ${error.message}`);
  }
  return source;
});

const financeLayer = layers.find(source => source.includes('HasebniFinancialToolsSelfTest'));
if (!financeLayer) throw new Error('Financial calculation self-test layer is missing.');

const sandbox = { window: {} };
vm.runInNewContext(financeLayer, sandbox, { timeout: 1500 });
const tools = sandbox.window.HasebniFinancialTools;
const report = sandbox.window.HasebniFinancialToolsSelfTest();
if (!tools || report.passed !== report.total) {
  throw new Error(`Financial formula self-test failed: ${JSON.stringify(report)}`);
}

function expectError(label, expectedName, operation) {
  try {
    operation();
  } catch (error) {
    if (error && error.name === expectedName) return;
    throw new Error(`${label}: expected ${expectedName}, got ${error?.name || error}`);
  }
  throw new Error(`${label}: expected ${expectedName}, but no error was thrown`);
}

expectError('Zero selling price', 'RangeError', () => tools.contributionMarginRatio(0, 10));
expectError('Negative contribution margin', 'RangeError', () => tools.breakEvenUnits(1000, 50, 60));
expectError('FIFO overdraw', 'RangeError', () => tools.fifoIssue([{ qty: 2, unitCost: 5 }], 3));
expectError('Negative weighted-average quantity', 'RangeError', () => tools.weightedAverageCost([{ qty: -1, unitCost: 5 }]));

const sourceLayers = [{ qty: 10, unitCost: 5 }, { qty: 10, unitCost: 7 }];
const fifo = tools.fifoIssue(sourceLayers, 12);
if (fifo.cost !== 64 || fifo.remaining[0].qty !== 0 || fifo.remaining[1].qty !== 8 ||
    sourceLayers[0].qty !== 10 || sourceLayers[1].qty !== 10) {
  throw new Error('FIFO issue/copy-on-write regression failed.');
}

const pdfLayer = layers.find(source => source.includes('async function exportPdfForViewing'));
if (!pdfLayer || !pdfLayer.includes('nativePlugin("HasebniPdfOpener")') ||
    !pdfLayer.includes('exportPdfForViewing(new Blob([r],{type:"application/pdf"})')) {
  throw new Error('Native PDF opener check failed: direct PDF export is not routed through the FileProvider opener.');
}

console.log(`Source verification passed: ${encoded.length} embedded JavaScript layers compile; ${report.passed}/${report.total} financial self-tests pass; negative-input and FIFO invariants pass.`);
