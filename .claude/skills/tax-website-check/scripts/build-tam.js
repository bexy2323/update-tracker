// Build a Tax A Minute .docx from a JSON spec: {click,title,open,key[],notes[],cta,src[[title,url]]}
const fs=require('fs');
const {Document,Packer,Paragraph,TextRun,ExternalHyperlink,LevelFormat}=require('docx');
const spec=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const F='Calibri',SZ=22;
const runs=t=>t.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(s=>s.startsWith('**')?new TextRun({text:s.slice(2,-2),bold:true,font:F,size:SZ}):new TextRun({text:s,font:F,size:SZ}));
const p=(children,o={})=>new Paragraph({children,spacing:{after:120},...o});
const bullet=t=>new Paragraph({children:runs(t),numbering:{reference:'b',level:0},spacing:{after:60}});
const ch=[
 p([new TextRun({text:'Clickbait Title: ',bold:true,font:F,size:SZ}),new TextRun({text:spec.click,font:F,size:SZ})]),
 p([new TextRun({text:spec.title,bold:true,font:F,size:SZ})]),
 p(runs(spec.open)),
 p([new TextRun({text:'Key Points:',bold:true,font:F,size:SZ})],{spacing:{after:60}}),
 ...spec.key.map(bullet),
 p([new TextRun({text:'Important Notes:',bold:true,font:F,size:SZ})],{spacing:{before:120,after:60}}),
 ...spec.notes.map(bullet),
 p(runs(spec.cta),{spacing:{before:120,after:120}}),
 p([new TextRun({text:'Source:',bold:true,font:F,size:SZ})],{spacing:{after:40}}),
];
for(const [t,u] of spec.src){ch.push(p([new TextRun({text:t,font:F,size:SZ})],{spacing:{after:20}}));ch.push(p([new ExternalHyperlink({link:u,children:[new TextRun({text:u,style:'Hyperlink',font:F,size:SZ})]})]));}
const doc=new Document({numbering:{config:[{reference:'b',levels:[{level:0,format:LevelFormat.BULLET,text:'•',alignment:'left',style:{paragraph:{indent:{left:540,hanging:270}}}}]}]},
 sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1134,bottom:1134,left:1134,right:1134}}},children:ch}]});
Packer.toBuffer(doc).then(b=>fs.writeFileSync(process.argv[3],b));
