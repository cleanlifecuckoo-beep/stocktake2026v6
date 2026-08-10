
var inv = {};
INVENTORY.forEach(function(item){ inv[item.barcode.trim()] = item; });

var qtyCounts   = {};
var historyLog  = [];
var recentScans = [];
var itemColors  = {};   /* barcode -> color string */
var clearing    = false;
var activeBc    = null;
var invEditBc   = null;
var invFilterOn = false;
var STORAGE_KEY = window.STORAGE_KEY || 'default';

function saveData(){
  try{
    localStorage.setItem(STORAGE_KEY+'_qty',    JSON.stringify(qtyCounts));
    localStorage.setItem(STORAGE_KEY+'_hist',   JSON.stringify(historyLog.slice(0,1000)));
    localStorage.setItem(STORAGE_KEY+'_recent', JSON.stringify(recentScans.slice(0,30)));
    localStorage.setItem(STORAGE_KEY+'_colors', JSON.stringify(itemColors));
    var l=document.getElementById('sync-lbl');
    l.textContent='Saved';
    setTimeout(function(){l.textContent='';},1400);
  }catch(e){showToast('Storage full — export dulu!');}
}
function loadData(){
  try{
    var q=localStorage.getItem(STORAGE_KEY+'_qty');    if(q) qtyCounts  =JSON.parse(q);
    var h=localStorage.getItem(STORAGE_KEY+'_hist');   if(h) historyLog =JSON.parse(h);
    var r=localStorage.getItem(STORAGE_KEY+'_recent'); if(r) recentScans=JSON.parse(r);
    var cl=localStorage.getItem(STORAGE_KEY+'_colors');if(cl) itemColors=JSON.parse(cl);
  }catch(e){}
  updateStats(); renderRecent();
}
function loadImportedInventory(){
  try{
    var saved=localStorage.getItem(STORAGE_KEY+'_inv');
    if(saved){
      var savedInv=JSON.parse(saved);
      var baseKeys={};
      INVENTORY.forEach(function(i){baseKeys[i.barcode.trim()]=true;});
      savedInv.forEach(function(i){
        var bc=i.barcode.trim();
        if(!baseKeys[bc]){INVENTORY.push(i);inv[bc]=i;}
        else{inv[bc].description=i.description;inv[bc].size=i.size||'';inv[bc].price=i.price;}
      });
    }
  }catch(e){}
}
function showToast(msg){
  var t=document.getElementById('toast');
  t.textContent=msg;t.classList.add('show');
  setTimeout(function(){t.classList.remove('show');},2200);
}
function fmtTime(ts){
  var d=new Date(ts);
  return d.toLocaleDateString('en-MY',{day:'2-digit',month:'short'})+' '+
         d.toLocaleTimeString('en-MY',{hour:'2-digit',minute:'2-digit'});
}
function escHtml(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function findItem(raw){
  if(!raw) return null;
  var t=raw.trim().replace(/^\t+|\t+$/g,'');
  if(!t) return null;
  if(inv[t])              return {key:t,item:inv[t]};
  var u=t.toUpperCase();
  if(inv[u])              return {key:u,item:inv[u]};
  var s=t.replace(/\s+/g,'').toUpperCase();
  if(inv[s])              return {key:s,item:inv[s]};
  return null;
}

var barcodeInput=document.getElementById('barcode-input');
var manualDebounce;
barcodeInput.addEventListener('keydown',function(e){
  if(e.key==='Enter'){
    clearTimeout(manualDebounce);
    var raw=barcodeInput.value.trim();
    if(raw) processScan(raw);
    e.preventDefault();
  }
});
barcodeInput.addEventListener('input',function(){
  if(clearing) return;
  clearTimeout(manualDebounce);
  var raw=barcodeInput.value.trim();
  if(!raw) return;
  manualDebounce=setTimeout(function(){
    raw=barcodeInput.value.trim();
    if(raw) processScan(raw);
  },500);
});

function processScan(raw){
  var found=findItem(raw);
  if(found){
    var key=found.key,item=found.item;
    var oldQty=qtyCounts[key]||0,newQty=oldQty+1;
    qtyCounts[key]=newQty;
    historyLog.unshift({ts:Date.now(),bc:key,desc:item.description,size:item.size||'',oldQty:oldQty,newQty:newQty,type:'scan'});
    recentScans=[key].concat(recentScans.filter(function(r){return r!==key;})).slice(0,30);
    activeBc=key;
    showResult(key,item,newQty,true);
    saveData();updateStats();renderRecent();
    clearing=true;
    barcodeInput.value='';
    barcodeInput.classList.remove('not-found');
    setTimeout(function(){clearing=false;barcodeInput.focus();},50);
  }else{
    activeBc=null;
    showResult(raw,null,0,false);
    barcodeInput.classList.add('not-found');
    setTimeout(function(){barcodeInput.classList.remove('not-found');},1500);
  }
}

function showResult(bc,item,qty,found){
  var el=document.getElementById('result-area');
  if(!found){
    el.innerHTML='<div class="result-card notfound">'+
      '<div class="result-bc">'+escHtml(bc)+'</div>'+
      '<div class="result-name" style="color:#dc2626">Barcode tidak dalam inventory</div>'+
      '<div class="result-price">Semak barcode dan cuba lagi</div></div>';
    return;
  }
  el.innerHTML='<div class="result-card found">'+
    '<div class="result-bc">'+escHtml(bc)+'</div>'+
    '<div class="result-name">'+escHtml(item.description)+'</div>'+
    (item.size?'<div class="result-size">Saiz: '+escHtml(item.size)+'</div>':'')+
    (itemColors[bc]?'<div class="result-color"><span class="item-color-dot" style="background:'+colorToHex(itemColors[bc])+'"></span>Warna: '+escHtml(itemColors[bc])+'</div>':'')+
    '<div class="result-price">RM '+item.price.toFixed(2)+'</div>'+
    '<div class="qty-controls">'+
      '<button class="qty-btn" onclick="adjustActive(-1)">&#8722;</button>'+
      '<input class="qty-input" type="number" id="active-qty" min="0" value="'+qty+'" />'+
      '<button class="qty-btn" onclick="adjustActive(1)">+</button>'+
      '<button class="save-btn" id="active-save" onclick="saveActive()">Save qty</button>'+
    '</div></div>';
}
function adjustActive(d){
  var inp=document.getElementById('active-qty');
  if(!inp) return;
  inp.value=Math.max(0,(parseInt(inp.value,10)||0)+d);
}
function saveActive(){
  var bc=activeBc;if(!bc){showToast('Tiada item dipilih');return;}
  var inp=document.getElementById('active-qty');if(!inp) return;
  var newQty=Math.max(0,parseInt(inp.value,10)||0);
  var item=inv[bc],oldQty=qtyCounts[bc]||0;
  if(newQty===oldQty){showToast('Tiada perubahan');return;}
  qtyCounts[bc]=newQty;
  historyLog.unshift({ts:Date.now(),bc:bc,desc:item?item.description:bc,size:item?item.size||'':'',oldQty:oldQty,newQty:newQty,type:'manual'});
  saveData();updateStats();renderRecent();
  var btn=document.getElementById('active-save');
  if(btn){btn.textContent='Saved \u2713';btn.classList.add('saved');}
  showToast('Qty dikemaskini \u2192 '+newQty);
}

function updateStats(){
  var vals=Object.values(qtyCounts);
  document.getElementById('s-total').textContent=vals.reduce(function(a,b){return a+b;},0);
  document.getElementById('s-skus').textContent=vals.filter(function(v){return v>0;}).length;
  document.getElementById('s-edits').textContent=historyLog.filter(function(h){return h.type==='manual';}).length;
}

function itemRowHtml(bc,item,qty,onclick,qtyClass,qtyVal){
  return '<div class="item-row" data-bc="'+escHtml(bc)+'" onclick="'+onclick+'(this)">'+
    '<div class="item-left">'+
      '<div class="item-bc">'+escHtml(bc)+'</div>'+
      '<div class="item-name">'+escHtml(item.description)+'</div>'+
      (item.size?'<div class="item-size">'+escHtml(item.size)+'</div>':'')+
      (itemColors[bc]?'<div class="item-color"><span class="item-color-dot" style="background:'+colorToHex(itemColors[bc])+'"></span>'+escHtml(itemColors[bc])+'</div>':'')+
      '<div class="item-price">RM '+item.price.toFixed(2)+'</div>'+
    '</div>'+
    '<div class="'+qtyClass+'">'+qtyVal+'</div>'+
  '</div>';
}

function renderRecent(){
  var el=document.getElementById('recent-section');
  if(!recentScans.length){el.innerHTML='<div class="empty-state">Belum ada scan<br>Scan barcode kat atas untuk mula</div>';return;}
  var html='';
  recentScans.forEach(function(bc){
    var item=inv[bc];if(!item) return;
    var qty=qtyCounts[bc]||0;
    html+=itemRowHtml(bc,item,qty,'tapRecent','item-qty'+(qty===0?' zero':''),qty);
  });
  el.innerHTML=html;
}
function tapRecent(el){
  var bc=el.getAttribute('data-bc'),item=inv[bc];if(!item) return;
  activeBc=bc;showResult(bc,item,qtyCounts[bc]||0,true);
}

function toggleInvFilter(){
  invFilterOn=!invFilterOn;
  var btn=document.getElementById('inv-filter-btn');
  btn.classList.toggle('active-filter',invFilterOn);
  btn.textContent=invFilterOn?'Semua':'Counted';
  renderInventory();
}
function renderInventory(){
  var el=document.getElementById('inv-list');
  var q=(document.getElementById('inv-search').value||'').toLowerCase();
  var rows=INVENTORY;
  if(q) rows=rows.filter(function(i){
    return i.barcode.toLowerCase().indexOf(q)>=0||
           i.description.toLowerCase().indexOf(q)>=0||
           (i.size&&i.size.toLowerCase().indexOf(q)>=0);
  });
  if(invFilterOn) rows=rows.filter(function(i){return (qtyCounts[i.barcode.trim()]||0)>0;});
  if(!rows.length){el.innerHTML='<div class="empty-state">'+(q||invFilterOn?'Tiada item dijumpai':'Tiada inventory')+'</div>';return;}
  var html='';
  rows.forEach(function(item){
    var bc=item.barcode.trim(),qty=qtyCounts[bc]||0,sel=(bc===invEditBc);
    html+='<div class="item-row'+(sel?' selected-row':'')+'" data-bc="'+escHtml(bc)+'" onclick="invOpenEdit(this)">'+
      '<div class="item-left">'+
        '<div class="item-bc">'+escHtml(bc)+'</div>'+
        '<div class="item-name">'+escHtml(item.description)+'</div>'+
        (item.size?'<div class="item-size">'+escHtml(item.size)+'</div>':'')+
        (itemColors[bc]?'<div class="item-color"><span class="item-color-dot" style="background:'+colorToHex(itemColors[bc])+'"></span>'+escHtml(itemColors[bc])+'</div>':'')+
        '<div class="item-price">RM '+item.price.toFixed(2)+'</div>'+
      '</div>'+
      '<div class="inv-row-qty '+(qty>0?'nonzero':'zero')+'">'+qty+'</div>'+
    '</div>';
  });
  el.innerHTML=html;
}
function invOpenEdit(el){
  var bc=el.getAttribute('data-bc'),item=inv[bc];if(!item) return;
  invEditBc=bc;
  document.getElementById('inv-edit-name').textContent=item.description;
  document.getElementById('inv-edit-size').textContent=item.size?'Saiz: '+item.size:'';
  document.getElementById('inv-edit-bc').textContent=bc+'  \u2022  RM '+item.price.toFixed(2);
  document.getElementById('inv-edit-qty').value=qtyCounts[bc]||0;
  var colorVal = itemColors[bc]||'';
  document.getElementById('inv-edit-color').value=colorVal;
  document.getElementById('inv-color-dot').style.background=colorVal?colorToHex(colorVal):'#fff';
  var btn=document.getElementById('inv-edit-save');
  btn.textContent='Save';btn.classList.remove('saved');
  document.getElementById('inv-edit-panel').style.display='block';
  setTimeout(function(){var s=document.querySelector('#inv-list .selected-row');if(s)s.scrollIntoView({block:'nearest'});},30);
  renderInventory();
}
function invCloseEdit(){
  invEditBc=null;
  document.getElementById('inv-edit-panel').style.display='none';
  renderInventory();
}
function invAdjust(d){
  var inp=document.getElementById('inv-edit-qty');if(!inp) return;
  inp.value=Math.max(0,(parseInt(inp.value,10)||0)+d);
}
function invSave(){
  var bc=invEditBc;if(!bc) return;
  var inp=document.getElementById('inv-edit-qty');
  var newQty=Math.max(0,parseInt(inp.value,10)||0);
  var item=inv[bc],oldQty=qtyCounts[bc]||0;
  var newColor=(document.getElementById('inv-edit-color').value||'').trim();
  var oldColor=itemColors[bc]||'';
  var qtyChanged=(newQty!==oldQty);
  var colorChanged=(newColor!==oldColor);
  if(!qtyChanged&&!colorChanged){showToast('Tiada perubahan');return;}
  if(qtyChanged){
    qtyCounts[bc]=newQty;
    historyLog.unshift({ts:Date.now(),bc:bc,desc:item?item.description:bc,size:item?item.size||'':'',oldQty:oldQty,newQty:newQty,type:'manual'});
  }
  if(colorChanged){
    if(newColor) itemColors[bc]=newColor;
    else delete itemColors[bc];
  }
  saveData();updateStats();
  document.querySelectorAll('#inv-list .item-row').forEach(function(row){
    if(row.getAttribute('data-bc')===bc){
      var q=row.querySelector('.inv-row-qty');
      if(q){q.textContent=newQty;q.className='inv-row-qty '+(newQty>0?'nonzero':'zero');}
    }
  });
  /* update color dot in edit panel live */
  document.getElementById('inv-color-dot').style.background=newColor?colorToHex(newColor):'#fff';
  var btn=document.getElementById('inv-edit-save');
  if(btn){btn.textContent='Saved \u2713';btn.classList.add('saved');}
  showToast('Qty dikemaskini \u2192 '+newQty);
}

function renderCounted(){
  var el=document.getElementById('counted-list');
  var q=(document.getElementById('counted-search').value||'').toLowerCase();
  var rows=[];
  Object.keys(qtyCounts).forEach(function(bc){
    if(qtyCounts[bc]>0&&inv[bc]) rows.push({bc:bc,item:inv[bc],qty:qtyCounts[bc]});
  });
  if(q) rows=rows.filter(function(r){
    return r.bc.toLowerCase().indexOf(q)>=0||
           r.item.description.toLowerCase().indexOf(q)>=0||
           (r.item.size&&r.item.size.toLowerCase().indexOf(q)>=0);
  });
  rows.sort(function(a,b){return b.qty-a.qty;});
  if(!rows.length){el.innerHTML='<div class="empty-state">'+(q?'Tiada item dijumpai':'Belum ada item dikira')+'</div>';return;}
  var html='';
  rows.forEach(function(r){
    html+=itemRowHtml(r.bc,r.item,r.qty,'tapCounted','item-qty',r.qty);
  });
  el.innerHTML=html;
}
function tapCounted(el){
  var bc=el.getAttribute('data-bc'),item=inv[bc];
  switchTab('scan');
  if(item){activeBc=bc;showResult(bc,item,qtyCounts[bc]||0,true);}
}

function renderHistory(){
  var el=document.getElementById('hist-list');
  var q=(document.getElementById('hist-search').value||'').toLowerCase();
  var rows=historyLog;
  if(q) rows=rows.filter(function(h){return h.bc.toLowerCase().indexOf(q)>=0||h.desc.toLowerCase().indexOf(q)>=0;});
  if(!rows.length){el.innerHTML='<div class="empty-state">Belum ada perubahan direkod</div>';return;}
  var html='';
  rows.forEach(function(h){
    var diff=h.newQty-h.oldQty,badge;
    if(h.type==='scan')  badge='<span class="badge scan">scan +1</span>';
    else if(diff>0)      badge='<span class="badge inc">+'+diff+'</span>';
    else if(diff<0)      badge='<span class="badge dec">'+diff+'</span>';
    else                 badge='<span class="badge set">set</span>';
    html+='<div class="hist-row">'+
      '<div class="hist-top"><div class="hist-name">'+escHtml(h.desc)+(h.size?'<span style="font-size:11px;color:#2563eb;font-weight:600;margin-left:6px">'+escHtml(h.size)+'</span>':'')+'</div>'+
      '<div class="hist-time">'+fmtTime(h.ts)+'</div></div>'+
      '<div class="hist-bc">'+escHtml(h.bc)+'</div>'+
      '<div class="hist-detail">'+badge+' <span>'+h.oldQty+' \u2192 '+h.newQty+'</span></div></div>';
  });
  el.innerHTML=html;
}

function switchTab(name){
  var tabs=['scan','inventory','counted','history','import'];
  tabs.forEach(function(t,i){
    document.getElementById('tab-'+t).classList.toggle('active',t===name);
    document.querySelectorAll('.tab')[i].classList.toggle('active',t===name);
  });
  if(name==='inventory') renderInventory();
  if(name==='counted')   renderCounted();
  if(name==='history')   renderHistory();
  if(name==='scan')      setTimeout(function(){barcodeInput.focus();},50);
}

function buildExportData(){
  var countRows=[['Barcode','Description','Size','Color','Price (RM)','Qty Counted']];
  INVENTORY.forEach(function(item){
    var bc=item.barcode.trim();
    countRows.push([bc,item.description,item.size||'',itemColors[bc]||'',item.price,qtyCounts[bc]||0]);
  });
  var histRows=[['Timestamp','Barcode','Description','Size','Color','Price (RM)','Old Qty','New Qty','Change','Type']];
  historyLog.forEach(function(h){
    var price=inv[h.bc]?inv[h.bc].price:'';
    histRows.push([fmtTime(h.ts),h.bc,h.desc,h.size||'',itemColors[h.bc]||'',price,h.oldQty,h.newQty,h.newQty-h.oldQty,h.type]);
  });
  return {countRows:countRows,histRows:histRows};
}
function exportXLSX(){
  if(typeof XLSX==='undefined'){showToast('Library tidak loaded');return;}
  var data=buildExportData(),wb=XLSX.utils.book_new(),dateStr=new Date().toISOString().slice(0,10);
  var ws1=XLSX.utils.aoa_to_sheet(data.countRows);
  ws1['!cols']=[{wch:18},{wch:40},{wch:12},{wch:12},{wch:14}];
  ws1['!freeze']={xSplit:0,ySplit:1};
  ws1['!autofilter']={ref:'A1:E'+data.countRows.length};
  XLSX.utils.book_append_sheet(wb,ws1,'Stock Count');
  var ws2=XLSX.utils.aoa_to_sheet(data.histRows);
  ws2['!cols']=[{wch:18},{wch:18},{wch:36},{wch:12},{wch:12},{wch:10},{wch:10},{wch:10},{wch:10}];
  ws2['!freeze']={xSplit:0,ySplit:1};
  XLSX.utils.book_append_sheet(wb,ws2,'Change History');
  XLSX.writeFile(wb,'Stocktake_'+window.BRANCH_SLUG+'_'+dateStr+'.xlsx');
  showToast('Excel downloaded!');
}
function exportCSV(){
  var data=buildExportData();
  var csv='\uFEFF'+data.countRows.map(function(r){
    return r.map(function(c){
      var s=String(c===null||c===undefined?'':c);
      return s.indexOf(',')>=0||s.indexOf('"')>=0?'"'+s.replace(/"/g,'""')+'"':s;
    }).join(',');
  }).join('\n');
  var blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
  var url=URL.createObjectURL(blob);
  var a=document.createElement('a');
  a.href=url;a.download='Stocktake_'+window.BRANCH_SLUG+'_'+new Date().toISOString().slice(0,10)+'.csv';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  showToast('CSV downloaded');
}

/* ── IMPORT ── */
var pendingImport=null;
function handleDragOver(e){e.preventDefault();document.getElementById('import-drop-zone').classList.add('drag-over');}
function handleDragLeave(e){document.getElementById('import-drop-zone').classList.remove('drag-over');}
function handleDrop(e){e.preventDefault();document.getElementById('import-drop-zone').classList.remove('drag-over');var f=e.dataTransfer.files;if(f.length>0)processImportFile(f[0]);}
function handleFileSelect(e){var f=e.target.files;if(f.length>0)processImportFile(f[0]);e.target.value='';}
function processImportFile(file){
  var name=file.name.toLowerCase();
  var isExcel=name.endsWith('.xlsx')||name.endsWith('.xls');
  var isCSV=name.endsWith('.csv');
  if(!isExcel&&!isCSV){showToast('Format tidak disokong. Guna .xlsx atau .csv');return;}
  showToast('Membaca fail...');
  var reader=new FileReader();
  reader.onload=function(e){
    try{
      var items=isCSV?parseCSVImport(e.target.result):parseExcelImport(new Uint8Array(e.target.result));
      if(!items.length){showToast('Tiada item dijumpai. Semak format kolum.');return;}
      var newItems=[],updatedItems=[],sameItems=[];
      items.forEach(function(item){
        var bc=item.barcode;
        if(!inv[bc]) newItems.push(item);
        else if(inv[bc].description!==item.description||inv[bc].price!==item.price||inv[bc].size!==item.size) updatedItems.push(item);
        else sameItems.push(item);
      });
      pendingImport=items;
      document.getElementById('prev-filename').textContent=file.name;
      document.getElementById('prev-total').textContent=items.length;
      document.getElementById('prev-new').textContent=newItems.length;
      document.getElementById('prev-updated').textContent=updatedItems.length;
      document.getElementById('prev-same').textContent=sameItems.length;
      document.getElementById('import-preview').style.display='block';
      var btn=document.getElementById('import-confirm-btn');
      btn.classList.add('ready');
      btn.textContent='\u2705 Sahkan & Import ('+(newItems.length+updatedItems.length)+' perubahan)';
      var logEl=document.getElementById('import-log'),logHtml='';
      newItems.slice(0,30).forEach(function(i){logHtml+='<div class="import-log-row added">+ BARU: '+i.barcode+' \u2014 '+i.description+(i.size?' ('+i.size+')':'')+' </div>';});
      if(newItems.length>30) logHtml+='<div class="import-log-row">... dan '+(newItems.length-30)+' item baru lagi</div>';
      updatedItems.slice(0,20).forEach(function(i){logHtml+='<div class="import-log-row updated">\u270E KEMASKINI: '+i.barcode+' \u2014 '+i.description+'</div>';});
      logEl.innerHTML=logHtml;logEl.style.display=logHtml?'block':'none';
    }catch(err){showToast('Ralat: '+err.message);}
  };
  if(isCSV) reader.readAsText(file,'UTF-8');
  else reader.readAsArrayBuffer(file);
}
function parseExcelImport(data){
  var wb=XLSX.read(data,{type:'array'});
  var ws=wb.Sheets[wb.SheetNames[0]];
  var rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});
  return parseRowsImport(rows);
}
function parseRowsImport(rows){
  if(!rows.length) return [];
  var hi=-1,cB=-1,cD=-1,cS=-1,cP=-1;
  for(var r=0;r<Math.min(5,rows.length);r++){
    var row=rows[r].map(function(c){return String(c).trim().toUpperCase();});
    var bi=row.findIndex(function(c){return c==='BARCODE'||c==='BAR CODE';});
    if(bi>=0){
      hi=r;cB=bi;
      cD=row.findIndex(function(c){return c.indexOf('DESCRIPTION')>=0;});
      cS=row.findIndex(function(c){return c==='SIZE'||c==='SAIZ'||c==='SIZE 1';});
      cP=row.findIndex(function(c){return c.indexOf('PRICE')>=0||c==='HARGA';});
      break;
    }
  }
  if(hi<0) throw new Error('Kolum BARCODE tidak dijumpai.');
  var items=[];
  for(var i=hi+1;i<rows.length;i++){
    var row=rows[i];
    var bc=String(row[cB]||'').trim().replace(/^\t+|\t+$/g,'');
    if(!bc) continue;
    var desc=cD>=0?String(row[cD]||'').trim():'';
    var size=cS>=0?String(row[cS]||'').trim():'';
    var price=cP>=0?parseFloat(row[cP])||0:0;
    items.push({barcode:bc,description:desc,size:size,price:price});
  }
  return items;
}
function parseCSVImport(text){
  var lines=text.replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n');
  var rows=lines.map(function(line){
    var result=[],cur='',inQ=false;
    for(var c=0;c<line.length;c++){
      if(line[c]==='"'){inQ=!inQ;}
      else if(line[c]===','&&!inQ){result.push(cur);cur='';}
      else{cur+=line[c];}
    }
    result.push(cur);return result;
  });
  return parseRowsImport(rows);
}
function confirmImport(){
  if(!pendingImport) return;
  var added=0,updated=0;
  pendingImport.forEach(function(item){
    var bc=item.barcode;
    if(!inv[bc]){inv[bc]=item;INVENTORY.push(item);added++;}
    else{inv[bc].description=item.description;inv[bc].size=item.size||'';inv[bc].price=item.price;updated++;}
  });
  try{localStorage.setItem(STORAGE_KEY+'_inv',JSON.stringify(INVENTORY));}catch(e){}
  var logEl=document.getElementById('import-log');
  logEl.innerHTML='<div class="import-log-row added">\u2705 Selesai! '+added+' item baru, '+updated+' dikemaskini.</div>';
  logEl.style.display='block';
  pendingImport=null;
  document.getElementById('import-confirm-btn').style.display='none';
  document.getElementById('prev-total').textContent=INVENTORY.length;
  showToast('\u2705 '+added+' baru, '+updated+' dikemaskini!');
}

/* ── Color helpers ── */
var COLOR_MAP = {
  'merah':'#ef4444','red':'#ef4444','biru':'#3b82f6','blue':'#3b82f6',
  'hijau':'#22c55e','green':'#22c55e','kuning':'#eab308','yellow':'#eab308',
  'hitam':'#1a1a1a','black':'#1a1a1a','putih':'#f5f5f5','white':'#f5f5f5',
  'kelabu':'#9ca3af','grey':'#9ca3af','gray':'#9ca3af',
  'coklat':'#92400e','brown':'#92400e','oren':'#f97316','orange':'#f97316',
  'ungu':'#8b5cf6','purple':'#8b5cf6','pink':'#ec4899','merah jambu':'#ec4899',
  'navy':'#1e3a8a','maroon':'#7f1d1d','cream':'#fef3c7','beige':'#f5f0e8',
  'gold':'#d97706','silver':'#94a3b8','perak':'#94a3b8','emas':'#d97706',
  'turquoise':'#14b8a6','teal':'#0d9488','lilac':'#c4b5fd','lavender':'#e9d5ff',
  'mint':'#a7f3d0','coral':'#fb7185','wine':'#7f1d1d','biru laut':'#1e3a8a',
  'biru muda':'#93c5fd','biru tua':'#1e40af','hijau tua':'#14532d',
  'hijau muda':'#86efac','merah tua':'#7f1d1d','merah muda':'#fda4af',
};
function colorToHex(colorStr) {
  if (!colorStr) return '#e5e5e5';
  var key = colorStr.trim().toLowerCase();
  if (COLOR_MAP[key]) return COLOR_MAP[key];
  /* try CSS color directly */
  if (/^#[0-9a-f]{3,6}$/i.test(key)) return key;
  return '#7c3aed';  /* default purple dot for unknown color names */
}

/* Live color dot preview while typing */
(function() {
  var colorInput = document.getElementById('inv-edit-color');
  if (colorInput) {
    colorInput.addEventListener('input', function() {
      var dot = document.getElementById('inv-color-dot');
      if (dot) dot.style.background = colorToHex(this.value);
    });
  }
})();

document.getElementById('topbar-date').textContent=
  new Date().toLocaleDateString('en-MY',{day:'numeric',month:'long',year:'numeric'});
loadImportedInventory();
loadData();
setTimeout(function(){barcodeInput.focus();},100);
if('serviceWorker' in navigator){
  window.addEventListener('load',function(){
    navigator.serviceWorker.register('./sw.js').catch(function(e){console.log('SW:',e);});
  });
}
