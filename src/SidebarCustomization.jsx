import {ArrowDown, ArrowUp, Pin, PinOff} from 'lucide-react';

export const sidebarLayoutKey = 'wb-sidebar-layout';

export function normalizeSidebarLayout(layout, toolNames) {
 const saved = new Set();
 const readGroup = group => (Array.isArray(layout?.[group]) ? layout[group] : []).filter(name => {
  if (!toolNames.includes(name) || saved.has(name)) return false;
  saved.add(name);
  return true;
 });
 const sidebar = readGroup('sidebar');
 const workspace = readGroup('workspace');
 return {sidebar, workspace: [...workspace, ...toolNames.filter(name => !saved.has(name))]};
}

export function SidebarCustomization({layout, tools, onChange}) {
 function move(name, from, to) {
  onChange({...layout, [from]: layout[from].filter(item => item !== name), [to]: [...layout[to], name]});
 }

 function reorder(group, name, neighbor) {
  const names = [...layout[group]];
  const index = names.indexOf(name);
  const neighborIndex = names.indexOf(neighbor);
  names[index] = neighbor;
  names[neighborIndex] = name;
  onChange({...layout, [group]: names});
 }

 return <div className="sidebar-customization">
  {Object.entries({sidebar: 'Main sidebar', workspace: 'Workspace tools'}).map(([group, title]) => {
   const names = layout[group].filter(name => tools.has(name));
   const other = group === 'sidebar' ? 'workspace' : 'sidebar';
   return <section key={group} aria-label={title}>
    <h3>{title}</h3>
    {names.length === 0 && <p className="sub">No optional tools here.</p>}
    <ul>
     {names.map((name, index) => <li key={name}>
      <span>{name}</span>
      <button type="button" className="icon-btn" aria-label={'Move ' + name + ' up'} disabled={index === 0} onClick={() => reorder(group, name, names[index - 1])}><ArrowUp size={16}/></button>
      <button type="button" className="icon-btn" aria-label={'Move ' + name + ' down'} disabled={index === names.length - 1} onClick={() => reorder(group, name, names[index + 1])}><ArrowDown size={16}/></button>
      <button type="button" className="secondary" onClick={() => move(name, group, other)}
       aria-label={group === 'sidebar' ? 'Move ' + name + ' to Workspace tools' : 'Show ' + name + ' in sidebar'}>
       {group === 'sidebar' ? <PinOff size={15}/> : <Pin size={15}/>}
       {group === 'sidebar' ? 'Unpin' : 'Pin'}
      </button>
     </li>)}
    </ul>
   </section>;
  })}
 </div>;
}
