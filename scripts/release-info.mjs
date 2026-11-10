export function parseApkInfo(badging,expectedVersion){
 const version=badging.match(/versionName='([^']+)'/)?.[1],versionCode=Number(badging.match(/versionCode='(\d+)'/)?.[1]),minSdk=Number(badging.match(/(?:minSdkVersion|sdkVersion):'(\d+)'/)?.[1]);
 if(!/package: name='cloud\.wiseliang\.palmquiz'/.test(badging)||version!==expectedVersion||!/^\d+\.\d+\.\d+$/.test(version)||!Number.isInteger(versionCode)||versionCode<1||!Number.isInteger(minSdk)||minSdk<1)throw Error('APK应用、版本或Android要求无效，未发布');
 const names={26:'8.0',27:'8.1',28:'9',29:'10',30:'11',31:'12',32:'12L',33:'13',34:'14',35:'15'};
 return{version,versionCode,minSdk,minAndroid:names[minSdk]??`API ${minSdk}`};
}
