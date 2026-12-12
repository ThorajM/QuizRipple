import { parsePastedQuestions, parseQuestionFile } from './questionFiles';
import { questionTemplate } from './questionTemplates';

test.each([['exam', 8], ['assessment', 2]])('%s CSV and JSON downloads describe equivalent questions', (kind, count) => {
  const csv = questionTemplate(kind, 'csv');
  const json = questionTemplate(kind, 'json');
  const csvImport = parseQuestionFile(csv.content, kind, csv.name);
  const jsonImport = parseQuestionFile(json.content, kind, json.name);
  expect(csvImport.format).toBe('CSV');
  expect(jsonImport.format).toBe('JSON');
  expect(jsonImport.questions).toHaveLength(count);
  expect(csvImport.questions).toEqual(jsonImport.questions);
});

test('quoted assessment CSV preserves commas, quotes and multiline prompts with legacy headers', () => {
  const csv = '\uFEFFprompt,A,B,answer\r\n"What does ""later"" mean,\r\nin this sentence?","After, in time",Before,"After, in time"';
  const { questions } = parseQuestionFile(csv, 'assessment', 'edited.CSV');
  expect(questions).toEqual([{
    text: 'What does "later" mean,\r\nin this sentence?',
    options: [{ text: 'After, in time', correct: true }, { text: 'Before', correct: false }]
  }]);
});

test('row errors identify invalid keys and protect against mismatched formats', () => {
  expect(() => parseQuestionFile('type,question,marks,correct,option1,option2\n\nmcq,A question,2,3,First,Second', 'exam', 'edited.csv'))
    .toThrow(/CSV row 3: Choose exactly one correct option/);
  expect(() => parseQuestionFile('question,option1,option2,correct\nWhich?,Same,same,same', 'assessment', 'edited.csv'))
    .toThrow(/CSV row 2: The correct column must match exactly one/);
  expect(() => parseQuestionFile(questionTemplate('exam', 'csv').content, 'assessment', 'edited.csv'))
    .toThrow(/Use the Assessment CSV template/);
});

test('JSON detection keeps zero-valued assessment metadata and preserves manual text entry', () => {
  const questions = parsePastedQuestions('Which answer?\n[x] Correct\n[ ] Wrong', 'assessment').questions;
  const imported = parseQuestionFile(JSON.stringify({ title: 'Practice', passingScore: 0, status: 'published', questions }), 'assessment');
  expect(imported).toEqual({ format: 'JSON', questions, metadata: { title: 'Practice', passingScore: 0 } });
});

test('type-specific examination fields reject data that would otherwise be ignored', () => {
  expect(() => parseQuestionFile('type,question,marks,correct,tolerance\ntrue-false,The statement,1,true,0.5', 'exam', 'edited.csv'))
    .toThrow(/CSV row 2: Tolerance is only used for numerical questions/);
});
