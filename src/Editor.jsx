import React,{useEffect,useRef} from 'react';
import * as monaco from 'monaco-editor';
import EditorWorker from '../node_modules/monaco-editor/esm/vs/editor/editor.worker.js?worker';
import TsWorker from '../node_modules/monaco-editor/esm/vs/language/typescript/ts.worker.js?worker';
import JsonWorker from '../node_modules/monaco-editor/esm/vs/language/json/json.worker.js?worker';
import CssWorker from '../node_modules/monaco-editor/esm/vs/language/css/css.worker.js?worker';
import HtmlWorker from '../node_modules/monaco-editor/esm/vs/language/html/html.worker.js?worker';
self.MonacoEnvironment={getWorker(_,label){if(label==='typescript'||label==='javascript')return new TsWorker();if(label==='json')return new JsonWorker();if(label==='css'||label==='scss'||label==='less')return new CssWorker();if(label==='html'||label==='handlebars'||label==='razor')return new HtmlWorker();return new EditorWorker();}};
monaco.editor.defineTheme('workbench',{base:'vs-dark',inherit:true,rules:[],colors:{'editor.background':'#121214','editorLineNumber.foreground':'#71717a','editor.lineHighlightBackground':'#18181b','editorCursor.foreground':'#fafafa'}});
export function Editor({file,content,onChange,readOnly=false,onReference,onSelection,range}){
 const el=useRef(null),change=useRef(onChange),model=useRef(null),refActions=useRef({}),syncing=useRef(false);change.current=onChange;refActions.current={onReference,onSelection};
 useEffect(()=>{
  const ext=file.split('.').pop();const lang=({ts:'typescript',tsx:'typescript',js:'javascript',jsx:'javascript',json:'json',ipynb:'json',css:'css',html:'html',md:'markdown',py:'python',yml:'yaml',yaml:'yaml',sh:'shell'})[ext]||'plaintext';
  const m=monaco.editor.createModel(content,lang);model.current=m;
  const editor=monaco.editor.create(el.current,{model:m,theme:'workbench',automaticLayout:true,minimap:{enabled:false},fontSize:13,lineHeight:21,scrollBeyondLastLine:false,readOnly,wordWrap:'on',padding:{top:12},overviewRulerLanes:0,renderLineHighlight:'line'});
  const selected=()=>{const range=editor.getSelection();if(!range)return null;const empty=range.isEmpty();return {startLine:range.startLineNumber,endLine:range.endLineNumber,text:empty?m.getLineContent(range.startLineNumber):m.getValueInRange(range)};};
  const sel=editor.onDidChangeCursorSelection(()=>refActions.current.onSelection?.(selected()));
  editor.addAction({id:'workbench-reference',label:'Send to Agent',contextMenuGroupId:'navigation',contextMenuOrder:1,run:()=>{const r=selected();if(r)refActions.current.onReference?.(r);}});
  if(range?.startLine){editor.setSelection(new monaco.Range(range.startLine,1,range.endLine||range.startLine, m.getLineMaxColumn(Math.min(m.getLineCount(),range.endLine||range.startLine))));editor.revealLineInCenter(range.startLine);}
  const sub=m.onDidChangeContent(()=>{if(!syncing.current)change.current?.(m.getValue());});
  return()=>{sel.dispose();sub.dispose();editor.dispose();m.dispose();};
 },[file,readOnly]);
 useEffect(()=>{const m=model.current;if(m&&m.getValue()!==content){syncing.current=true;try{m.setValue(content)}finally{syncing.current=false}}},[content]);
 return <div className="monaco" ref={el}/>;
}
export function DiffEditor({file,original,modified,onReference}){
 const el=useRef(null);
 useEffect(()=>{
  const lang=({ts:'typescript',tsx:'typescript',js:'javascript',json:'json',md:'markdown',css:'css',html:'html',py:'python'})[file.split('.').pop()]||'plaintext';
  const a=monaco.editor.createModel(original,lang),b=monaco.editor.createModel(modified,lang);
  const editor=monaco.editor.createDiffEditor(el.current,{theme:'workbench',automaticLayout:true,readOnly:true,renderSideBySide:false,minimap:{enabled:false},fontSize:13,scrollBeyondLastLine:false});
  editor.setModel({original:a,modified:b});
  for(const side of [editor.getOriginalEditor(),editor.getModifiedEditor()])side.addAction({id:'workbench-diff-reference',label:'Send to Agent',contextMenuGroupId:'navigation',run:()=>{const sel=side.getSelection(),m=side.getModel();if(!sel||!m)return;onReference?.({startLine:sel.startLineNumber,endLine:sel.endLineNumber,text:(side===editor.getOriginalEditor()?'Original:\n':'Modified:\n')+(sel.isEmpty()?m.getLineContent(sel.startLineNumber):m.getValueInRange(sel))})}});
  return()=>{editor.dispose();a.dispose();b.dispose();};
 },[file,original,modified]);
 return <div className="monaco" ref={el}/>;
}
