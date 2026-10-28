import { DatabaseSync } from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
export function openDb(dir){mkdirSync(dir,{recursive:true,mode:0o700});const db=new DatabaseSync(path.join(dir,'quiz.sqlite'));db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'user',created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS banks(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,shared INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS questions(id TEXT PRIMARY KEY,bank_id TEXT NOT NULL REFERENCES banks(id) ON DELETE CASCADE,data TEXT NOT NULL,analysis TEXT,status TEXT NOT NULL DEFAULT 'pending',error TEXT,attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,answer TEXT NOT NULL,result TEXT NOT NULL,created INTEGER NOT NULL,exam_id TEXT);
CREATE TABLE IF NOT EXISTS attempt_receipts(attempt_id TEXT PRIMARY KEY REFERENCES attempts(id) ON DELETE CASCADE,received INTEGER NOT NULL,client_created INTEGER,time_adjusted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id,created);
CREATE TABLE IF NOT EXISTS favorites(user_id TEXT NOT NULL REFERENCES users(id),question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,PRIMARY KEY(user_id,question_id));
CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),question_id TEXT,created INTEGER NOT NULL,title TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,role TEXT NOT NULL,text TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS exams(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),bank_id TEXT NOT NULL REFERENCES banks(id),questions TEXT NOT NULL,answers TEXT NOT NULL DEFAULT '{}',started INTEGER NOT NULL,deadline INTEGER NOT NULL,submitted INTEGER,result TEXT);
CREATE TABLE IF NOT EXISTS previews(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),data TEXT NOT NULL,created INTEGER NOT NULL);
`);return db;}
