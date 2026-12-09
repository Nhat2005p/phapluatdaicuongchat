import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { connectDB } from '../backend/dist/config/db.js';
import { runSeed } from '../backend/dist/scripts/seed.js';
import { RetrievalEvaluationService } from '../backend/dist/services/retrievalEvaluationService.js';

const ROOT = process.cwd();

async function runTests() {
  console.log('🧪 [TEST] Kiểm định 2 Bộ Dataset Chuẩn theo yêu cầu Giảng viên (Fine-tune LLM & Test Retrieval)...');

  // 1. Kiểm định Bộ 1: Dataset Fine-tune LLM
  const ftPath = path.join(ROOT, 'data', 'datasets', 'llm_finetune_dataset.json');
  const ftTrainPath = path.join(ROOT, 'data', 'datasets', 'llm_finetune_train.jsonl');
  const ftValPath = path.join(ROOT, 'data', 'datasets', 'llm_finetune_val.jsonl');
  const ftTestPath = path.join(ROOT, 'data', 'datasets', 'llm_finetune_test.jsonl');
  const ftReportPath = path.join(ROOT, 'data', 'datasets', 'llm_finetune_report.json');

  assert.ok(fs.existsSync(ftPath), 'Thiếu file data/datasets/llm_finetune_dataset.json');
  assert.ok(fs.existsSync(ftTrainPath), 'Thiếu file data/datasets/llm_finetune_train.jsonl');
  assert.ok(fs.existsSync(ftValPath), 'Thiếu file data/datasets/llm_finetune_val.jsonl');
  assert.ok(fs.existsSync(ftTestPath), 'Thiếu file data/datasets/llm_finetune_test.jsonl');
  assert.ok(fs.existsSync(ftReportPath), 'Thiếu file data/datasets/llm_finetune_report.json');

  const ftData = JSON.parse(fs.readFileSync(ftPath, 'utf-8'));
  assert.ok(ftData.length >= 1200, `Số mẫu Fine-tune LLM phải >= 1200, thực tế: ${ftData.length}`);

  for (const item of ftData) {
    assert.ok(item.sample_id, 'Mẫu thiếu sample_id');
    assert.ok(['train', 'validation', 'test'].includes(item.split), `Split không hợp lệ: ${item.split}`);
    assert.ok(item.context && item.context.trim().length > 10, `Mẫu ${item.sample_id} thiếu grounded context`);
    assert.ok(item.output && item.output.trim().length > 30, `Mẫu ${item.sample_id} thiếu target output`);
    assert.ok(Array.isArray(item.messages) && item.messages.length >= 3, `Mẫu ${item.sample_id} sai cấu trúc ChatML messages`);
  }

  const normKey = (x) => `${x.instruction} ${x.input}`.toLowerCase().replace(/\s+/g, ' ').trim();
  const trainKeys = new Set(ftData.filter((x) => x.split === 'train').map(normKey));
  const valLeak = ftData.filter((x) => x.split === 'validation' && trainKeys.has(normKey(x))).length;
  const testLeak = ftData.filter((x) => x.split === 'test' && trainKeys.has(normKey(x))).length;
  assert.equal(valLeak, 0, 'Phát hiện rò rỉ dữ liệu (Data Leakage) giữa Train và Validation!');
  assert.equal(testLeak, 0, 'Phát hiện rò rỉ dữ liệu (Data Leakage) giữa Train và Test!');
  console.log(`  ✅ PASS Bộ 1 (LLM Fine-tune Dataset): ${ftData.length} mẫu QLoRA, 0 Data Leakage.`);

  // 2. Kiểm định Bộ 2: Dataset Test Phần Retrieval & Chấm điểm IR trực tiếp
  const retPath = path.join(ROOT, 'data', 'datasets', 'retrieval_test_dataset.json');
  assert.ok(fs.existsSync(retPath), 'Thiếu file data/datasets/retrieval_test_dataset.json');
  const retCases = JSON.parse(fs.readFileSync(retPath, 'utf-8'));
  assert.ok(retCases.length >= 120, `Số ca kiểm thử Retrieval phải >= 120, thực tế: ${retCases.length}`);

  await connectDB();
  await runSeed();

  const report = await RetrievalEvaluationService.runBenchmarkEvaluation(retCases, false);
  console.log(
    `  📊 Metrics Retrieval: Hit@1=${(report.metrics.hit_at_1 * 100).toFixed(1)}% | Hit@3=${(report.metrics.hit_at_3 * 100).toFixed(1)}% | Hit@5=${(report.metrics.hit_at_5 * 100).toFixed(1)}% | Recall@5=${(report.metrics.recall_at_5 * 100).toFixed(1)}% | MRR@5=${(report.metrics.mrr_at_5 * 100).toFixed(1)}% | nDCG@5=${(report.metrics.ndcg_at_5 * 100).toFixed(1)}% | NegReject=${(report.metrics.negative_rejection_rate * 100).toFixed(1)}%`
  );

  assert.ok(report.metrics.hit_at_5 >= 0.93, `Hit@5 (${report.metrics.hit_at_5}) thấp hơn ngưỡng 0.93`);
  assert.ok(report.metrics.recall_at_5 >= 0.88, `Recall@5 (${report.metrics.recall_at_5}) thấp hơn ngưỡng 0.88`);
  assert.ok(report.metrics.mrr_at_5 >= 0.78, `MRR@5 (${report.metrics.mrr_at_5}) thấp hơn ngưỡng 0.78`);
  assert.equal(report.metrics.negative_rejection_rate, 1, 'Out-of-KB Negative Rejection Rate phải đạt 100%!');

  console.log('🎉 ALL DATASET & RETRIEVAL BENCHMARK TESTS PASSED!');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('❌ Test thất bại:', err);
  process.exit(1);
});
