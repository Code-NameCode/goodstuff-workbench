const build=require('./electron-builder.piper.cjs');
module.exports={...build,directories:{...build.directories,output:process.env.GOODSTUFF_BUILD_OUTPUT||build.directories.output},win:{...build.win,signtoolOptions:{sign:'./scripts/sign-local.cjs',signingHashAlgorithms:['sha256']}}};
