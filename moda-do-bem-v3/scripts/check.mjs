import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
function verify(dir) {
  for (const item of readdirSync(dir,{withFileTypes:true})) {
    const path=join(dir,item.name);
    if (item.isDirectory() && ['src','api','tests','public','scripts','v4'].includes(item.name)) verify(path);
    if (item.isFile() && /\.(?:m?js)$/.test(item.name)) {
      const result=spawnSync(process.execPath,['--check',path],{stdio:'inherit'});
      if (result.status!==0) process.exitCode=1;
    }
  }
}
verify('.');

