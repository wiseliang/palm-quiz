function positive(name,fallback){const value=process.env[name];if(value===undefined||value==='')return fallback;const n=Number(value);if(!Number.isSafeInteger(n)||n<1)throw Error(`${name} 必须是正整数`);return n;}
export const IMPORT_LIMITS=Object.freeze({
 maxSourceChars:positive('IMPORT_MAX_SOURCE_CHARS',2000000),
 maxFileBytes:positive('IMPORT_MAX_FILE_MB',80)*1024*1024,
 maxPdfPages:positive('IMPORT_MAX_PDF_PAGES',1000),
 maxQuestions:positive('IMPORT_MAX_QUESTIONS',20000),
 maxJsonBytes:positive('IMPORT_MAX_JSON_MB',128)*1024*1024,
 chunkChars:3000,
 chunkOverlap:900,
});
export const sourceLimitLabel=()=>`${IMPORT_LIMITS.maxSourceChars.toLocaleString('zh-CN')} 字符`;
