import React,{useEffect,useRef} from 'react';
import * as monaco from 'monaco-editor';
import EditorWorker from '../node_modules/monaco-editor/esm/vs/editor/editor.worker.js?worker';
import TsWorker from '../node_modules/monaco-editor/esm/vs/language/typescript/ts.worker.js?worker';
import JsonWorker from '../node_modules/monaco-editor/esm/vs/language/json/json.worker.js?worker';
import CssWorker from '../node_modules/monaco-editor/esm/vs/language/css/css.worker.js?worker';
import HtmlWorker from '../node_modules/monaco-editor/esm/vs/language/html/html.worker.js?worker';
import {bloodLangThemeId} from './themes.js';
self.MonacoEnvironment={getWorker(_,label){if(label==='typescript'||label==='javascript')return new TsWorker();if(label==='json')return new JsonWorker();if(label==='css'||label==='scss'||label==='less')return new CssWorker();if(label==='html'||label==='handlebars'||label==='razor')return new HtmlWorker();return new EditorWorker();}};
monaco.editor.defineTheme('workbench',{base:'vs-dark',inherit:true,rules:[],colors:{'editor.background':'#121214','editorLineNumber.foreground':'#71717a','editor.lineHighlightBackground':'#18181b','editorCursor.foreground':'#fafafa'}});
monaco.editor.defineTheme(bloodLangThemeId,{
 base:'vs-dark',
 inherit:true,
 rules:[
  {token:'',foreground:'f0f0f0'},
  {token:'keyword',foreground:'ff6477'},
  {token:'storage',foreground:'ff6477'},
  {token:'type',foreground:'93baed'},
  {token:'type.identifier',foreground:'93baed'},
  {token:'entity.name.function',foreground:'d1bc8c'},
  {token:'number',foreground:'e0ae57'},
  {token:'constant',foreground:'e0ae57'},
  {token:'string',foreground:'a8c59c'},
  {token:'regexp',foreground:'a8c59c'},
  {token:'comment',foreground:'aaa29e',fontStyle:'italic'},
  {token:'operator',foreground:'ff8795'},
  {token:'delimiter',foreground:'a8a195'},
  {token:'invalid',foreground:'ff6477'}
 ],
 colors:{
  'editor.background':'#0a0a0a','editor.foreground':'#f0f0f0',
  'editorLineNumber.foreground':'#aaa29e','editorLineNumber.activeForeground':'#ff6477',
  'editor.lineHighlightBackground':'#211417','editorCursor.foreground':'#ff4258',
  'editor.selectionBackground':'#642332','editor.inactiveSelectionBackground':'#351a20',
  'editor.selectionHighlightBackground':'#64233288','editor.wordHighlightBackground':'#64233266',
  'editor.wordHighlightStrongBackground':'#8d233588','editor.findMatchBackground':'#8d2335',
  'editor.findMatchHighlightBackground':'#642332','editorBracketMatch.background':'#32181d',
  'editorBracketMatch.border':'#dc1f3a','editorGutter.background':'#0a0a0a',
  'editorWidget.background':'#131211','editorWidget.border':'#74313c',
  'focusBorder':'#ff6477','list.activeSelectionBackground':'#642332','list.activeSelectionForeground':'#ffffff',
  'editorError.foreground':'#ff6477','editorWarning.foreground':'#e0ae57','editorInfo.foreground':'#93baed',
  'diffEditor.insertedLineBackground':'#7ccd8e19','diffEditor.removedLineBackground':'#fb989019',
  'diffEditor.insertedTextBackground':'#7ccd8e30','diffEditor.removedTextBackground':'#fb989030'
 }
});

function currentEditorTheme(){
 return document.documentElement.dataset.theme===bloodLangThemeId?bloodLangThemeId:'workbench';
}

function watchEditorTheme(editor,codeEditor=editor){
 const root=document.documentElement;
 const defaultFont=codeEditor.getOption(monaco.editor.EditorOption.fontFamily);
 let activeTheme;
 let disposed=false;
 function apply(){
  const nextTheme=currentEditorTheme();
  if(nextTheme===activeTheme)return;
  monaco.editor.setTheme(nextTheme);
  if(nextTheme===bloodLangThemeId){
   const fontFamily=getComputedStyle(root).getPropertyValue('--blood-code-font').trim();
   editor.updateOptions({fontFamily});
   document.fonts?.load('13px "WB Blood Open Mono"').then(()=>{
    if(!disposed&&currentEditorTheme()===bloodLangThemeId)monaco.editor.remeasureFonts();
   }).catch(()=>{});
  }else if(activeTheme===bloodLangThemeId){
   editor.updateOptions({fontFamily:defaultFont});
  }
  activeTheme=nextTheme;
 }
 const observer=new MutationObserver(apply);
 observer.observe(root,{attributes:true,attributeFilter:['data-theme']});
 apply();
 return ()=>{disposed=true;observer.disconnect();};
}

export function Editor({file,content,onChange,readOnly=false,onReference,onSelection,range}){
 const el=useRef(null),change=useRef(onChange),model=useRef(null),refActions=useRef({}),syncing=useRef(false);change.current=onChange;refActions.current={onReference,onSelection};
 useEffect(()=>{
  const ext=file.split('.').pop();const lang=({ts:'typescript',tsx:'typescript',js:'javascript',jsx:'javascript',json:'json',ipynb:'json',css:'css',html:'html',md:'markdown',py:'python',yml:'yaml',yaml:'yaml',sh:'shell'})[ext]||'plaintext';
  const m=monaco.editor.createModel(content,lang);model.current=m;
  const editor=monaco.editor.create(el.current,{model:m,theme:currentEditorTheme(),automaticLayout:true,minimap:{enabled:false},fontSize:13,lineHeight:21,scrollBeyondLastLine:false,readOnly,wordWrap:'on',padding:{top:12},overviewRulerLanes:0,renderLineHighlight:'line'});
  const stopWatchingTheme=watchEditorTheme(editor);
  const selected=()=>{const range=editor.getSelection();if(!range)return null;const empty=range.isEmpty();return {startLine:range.startLineNumber,endLine:range.endLineNumber,text:empty?m.getLineContent(range.startLineNumber):m.getValueInRange(range)};};
  const sel=editor.onDidChangeCursorSelection(()=>refActions.current.onSelection?.(selected()));
  editor.addAction({id:'workbench-reference',label:'Send to Agent',contextMenuGroupId:'navigation',contextMenuOrder:1,run:()=>{const r=selected();if(r)refActions.current.onReference?.(r);}});
  if(range?.startLine){editor.setSelection(new monaco.Range(range.startLine,1,range.endLine||range.startLine, m.getLineMaxColumn(Math.min(m.getLineCount(),range.endLine||range.startLine))));editor.revealLineInCenter(range.startLine);}
  const sub=m.onDidChangeContent(()=>{if(!syncing.current)change.current?.(m.getValue());});
  return()=>{stopWatchingTheme();sel.dispose();sub.dispose();editor.dispose();m.dispose();};
 },[file,readOnly]);
 useEffect(()=>{const m=model.current;if(m&&m.getValue()!==content){syncing.current=true;try{m.setValue(content)}finally{syncing.current=false}}},[content]);
 return <div className="monaco" ref={el}/>;
}
export function DiffEditor({file,original,modified,onReference}){
 const el=useRef(null);
 useEffect(()=>{
  const lang=({ts:'typescript',tsx:'typescript',js:'javascript',json:'json',md:'markdown',css:'css',html:'html',py:'python'})[file.split('.').pop()]||'plaintext';
  const a=monaco.editor.createModel(original,lang),b=monaco.editor.createModel(modified,lang);
  const editor=monaco.editor.createDiffEditor(el.current,{theme:currentEditorTheme(),automaticLayout:true,readOnly:true,renderSideBySide:false,minimap:{enabled:false},fontSize:13,scrollBeyondLastLine:false});
  const stopWatchingTheme=watchEditorTheme(editor,editor.getOriginalEditor());
  editor.setModel({original:a,modified:b});
  for(const side of [editor.getOriginalEditor(),editor.getModifiedEditor()])side.addAction({id:'workbench-diff-reference',label:'Send to Agent',contextMenuGroupId:'navigation',run:()=>{const sel=side.getSelection(),m=side.getModel();if(!sel||!m)return;onReference?.({startLine:sel.startLineNumber,endLine:sel.endLineNumber,text:(side===editor.getOriginalEditor()?'Original:\n':'Modified:\n')+(sel.isEmpty()?m.getLineContent(sel.startLineNumber):m.getValueInRange(sel))})}});
  return()=>{stopWatchingTheme();editor.dispose();a.dispose();b.dispose();};
 },[file,original,modified]);
 return <div className="monaco" ref={el}/>;
}
