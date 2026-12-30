import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createProjectLibrary,validProjectName} from '../project-library.mjs';

test('Biblioteca local verifica integridad y conserva proyectos independientes',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-library-'));
  try {
    const library=createProjectLibrary(dir),p={version:1,projectId:randomUUID(),projectName:'Luna',revision:2,media:[],tracks:[],clips:[],captions:[]};
    assert.equal(validProjectName('  '),false);assert.equal(validProjectName('x'.repeat(81)),false);
    await library.put(p);assert.equal((await library.read(p.projectId)).projectName,'Luna');
    assert.equal((await library.list()).length,1);
    const file=path.join(dir,p.projectId+'.json'),raw=await fs.readFile(file,'utf8');
    await fs.writeFile(file,raw.replace('Luna','Sol'));await assert.rejects(library.read(p.projectId),/dañado/);
    assert.equal((await library.list())[0].damaged,true);
    await library.remove(p.projectId);assert.deepEqual(await library.list(),[]);
    await assert.rejects(library.read('../escape'));
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
