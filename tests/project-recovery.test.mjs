import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createProjectRecovery} from '../project-recovery.mjs';

test('La retención conserva puntos protegidos y detecta versiones dañadas',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-history-'));
  try {
    const store=createProjectRecovery(dir),project={version:1,projectId:randomUUID(),revision:0,media:[],tracks:[],clips:[],captions:[]};
    const pin=await store.save(project,{label:'Revisión',pinned:true});
    let last;for(let i=1;i<=45;i++)last=await store.save({...project,revision:i});
    const rows=await store.list();assert.equal(rows.length,41);assert.ok(rows.some(m=>m.id===pin.id));
    assert.equal((await store.read(pin.id)).revision,0);
    await fs.writeFile(path.join(dir,last.id+'.project.json'),'dañado');
    await assert.rejects(store.read(last.id),/dañado/);
    const restarted=createProjectRecovery(dir),latest=await restarted.latest();
    assert.equal(latest.project.revision,44);
    await assert.rejects(restarted.read('../project.json'));
    await restarted.remove(pin.id);assert.equal((await restarted.list()).some(m=>m.id===pin.id),false);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
