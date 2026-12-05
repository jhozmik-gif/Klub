import {spawnSync} from 'node:child_process'
import {cp,mkdir} from 'node:fs/promises'
import path from 'node:path'

const archive=process.argv[2]
if(!archive||!path.isAbsolute(archive))throw new Error('Zadejte absolutní cestu pro archiv.')
await mkdir('dist/server/drizzle',{recursive:true})
await cp('drizzle','dist/server/drizzle',{recursive:true})
const result=spawnSync('tar',['-czf',archive,'.openai/hosting.json','dist/server','dist/drizzle','drizzle'],{stdio:'inherit'})
if(result.status!==0)process.exit(result.status??1)
