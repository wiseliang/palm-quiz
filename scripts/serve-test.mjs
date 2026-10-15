import {createApp} from '../server/index.mjs';
const s=createApp({worker:false});s.app.listen(4521,'127.0.0.1',()=>console.log('测试服务 4521'));
