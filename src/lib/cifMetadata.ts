/** Small metadata reader: quoted/semicolon values and loop/scalar categories. Never changes coordinates. */
export function cifCategories(cif: string) {
  const tokens: {value:string; literal:boolean}[] = [];
  const lines=cif.split(/\r?\n/);
  for(let i=0;i<lines.length;i++) {
    if(lines[i].startsWith(';')) { const block=[lines[i].slice(1)]; while(++i<lines.length&&!lines[i].startsWith(';')) block.push(lines[i]); tokens.push({value:block.join('\n'),literal:true}); continue; }
    const re=/(?:^|\s)(?:'([^']*)'(?=\s|$)|"([^"]*)"(?=\s|$)|(\S+))/g; let match;
    while((match=re.exec(lines[i]))) { if(match[3]?.startsWith('#')) break; tokens.push({value:match[1]??match[2]??match[3],literal:match[3]===undefined}); }
  }
  const result=new Map<string,Record<string,string>[]>();
  const special=(i:number)=>!tokens[i]?.literal&&/^(?:_|loop_|data_|save_|stop_)/.test(tokens[i]?.value??'');
  for(let i=0;i<tokens.length;) {
    const t=tokens[i++];
    if(!t.literal&&t.value==='loop_') {
      const headers:string[]=[];while(tokens[i]?.value.startsWith('_')&&!tokens[i].literal)headers.push(tokens[i++].value);
      if(!headers.length)continue;
      const rows:Record<string,string>[]=[];
      while(i<tokens.length&&!special(i)){const values:string[]=[];while(values.length<headers.length&&i<tokens.length&&!special(i))values.push(tokens[i++].value);if(values.length!==headers.length)break;rows.push(Object.fromEntries(headers.map((h,j)=>[h,values[j]])));}
      const cat=headers[0].split('.')[0];result.set(cat,[...(result.get(cat)??[]),...rows]);
    } else if(!t.literal&&t.value.startsWith('_')&&tokens[i]&&!special(i)) {
      const cat=t.value.split('.')[0],rows=result.get(cat)??[{}];rows[0][t.value]=tokens[i++].value;result.set(cat,rows);
    }
  }
  return result;
}

/** Explicit label-chain bindings stay separate from author aliases. */
export function cifEntityMetadata(cif: string) {
  const categories = cifCategories(cif);
  const polymerKinds = new Map<string, 'protein' | 'nucleic'>();
  for (const row of categories.get('_entity_poly') ?? []) {
    const id = row['_entity_poly.entity_id'], type = row['_entity_poly.type'];
    if (id && /^polypeptide\(/.test(type ?? '')) polymerKinds.set(id, 'protein');
    else if (id && /^poly(?:ribo|deoxyribo)nucleotide/.test(type ?? '')) polymerKinds.set(id, 'nucleic');
  }
  const labelEntities = new Map<string, Set<string>>();
  for (const row of categories.get('_struct_asym') ?? []) {
    const label = row['_struct_asym.id'], entity = row['_struct_asym.entity_id'];
    if (!label || !entity || ['.', '?'].includes(label) || ['.', '?'].includes(entity)) continue;
    const ids = labelEntities.get(label) ?? new Set<string>();
    ids.add(entity); labelEntities.set(label, ids);
  }
  return { categories, polymerKinds, labelEntities };
}

/** Entity declarations distinguish modified polymer residues from free HETATM ligands. */
export function cifPolymerEntityKinds(cif: string): Map<string, 'protein' | 'nucleic'> {
  return cifEntityMetadata(cif).polymerKinds;
}

