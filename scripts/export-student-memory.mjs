import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {nextReview} from '../web/learning.js';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source=fs.readFileSync(path.join(root,'web/student-memory.js'),'utf8').replace(/^import .*\n/,'');
const output='// Generated from palm-quiz/web/student-memory.js. Do not edit.\n// source-sha256: '+createHash('sha256').update(source+nextReview.toString()).digest('hex')+'\nconst nextReview='+nextReview.toString()+';\n'+source;
if(process.argv[2]){fs.mkdirSync(path.dirname(process.argv[2]),{recursive:true});fs.writeFileSync(process.argv[2],output)}else process.stdout.write(output);
