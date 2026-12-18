// Literal inputs for the Git oracle and independent expectations for the drawn files.
import type { Hunk } from '../../../../src/index.ts';

export const ORIGINAL = ['[web]', 'port = 8080', 'workers = 2', 'timeout = 30', '[admin]', 'port = 9000'];
export const EXPECTED_HUNK: Hunk = { oldStart: 2, oldLines: 3, newStart: 2, newLines: 4, ops: ['=', '-', '+', '+', '='], lines: ['port = 8080', 'workers = 2', 'workers = 4', 'backlog = 64', 'timeout = 30'] };
export const AFTER = ['[web]', 'port = 8080', 'workers = 4', 'backlog = 64', 'timeout = 30', '[admin]', 'port = 9000'];
