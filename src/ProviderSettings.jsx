import React, {useEffect, useState} from 'react';

const validId = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/;

export function ProviderSettings({agents, api, preferences, onChange}) {
 const [runtime, setRuntime] = useState('opencode');
 const [catalog, setCatalog] = useState([]);
 const [provider, setProvider] = useState('');
 const [model, setModel] = useState('');
 const selected = preferences[runtime];
 const choices = [...new Map([...catalog, ...(selected || [])].map(item => [item.id, item])).values()];

 useEffect(() => {
  let active = true;
  setCatalog([]);
  api('composer/models?agent=' + encodeURIComponent(runtime))
   .then(result => { if (active) setCatalog(result.models); })
   .catch(() => {});
  return () => { active = false; };
 }, [runtime, api]);

 function addModel(event) {
  event.preventDefault();
  const id = runtime === 'opencode' ? provider.trim() + '/' + model.trim() : model.trim();
  if (!validId.test(id) || (runtime === 'opencode' && !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(provider.trim()))) {
   event.currentTarget.querySelector('input:last-of-type')?.focus();
   return;
  }
  onChange(runtime, [...new Map([...(selected || catalog), {id, label: id}].map(item => [item.id, item])).values()]);
  setModel('');
 }

 return <section className="provider-settings">
  <h2>Providers and models</h2>
  <p className="sub"><a href="/standalone/">Open Workbench Standalone</a> to connect directly to providers from this device.</p>
  <label>Agent runtime
   <select value={runtime} onChange={event => {setRuntime(event.target.value); setModel('');}}>
    {agents.filter(agent => agent.id !== 'hermes').map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
   </select>
  </label>
  <p className="sub">Connect provider accounts in your agent CLI. Add model IDs here and choose which models appear in the composer.</p>
  <form className="provider-form" onSubmit={addModel}>
   {runtime === 'opencode' && <label>Provider ID<input required value={provider} onChange={event => setProvider(event.target.value)} placeholder="openrouter" /></label>}
   <label>Model ID<input required maxLength={120} value={model} onChange={event => setModel(event.target.value)} placeholder={runtime === 'opencode' ? 'provider’s model ID' : 'Model ID from your agent'} /></label>
   <button className="secondary" type="submit">Add model</button>
  </form>
  <label className="model-check"><input type="checkbox" checked={selected == null} onChange={event => onChange(runtime, event.target.checked ? null : catalog)} /> Show all discovered models</label>
  {choices.map(item => <label className="model-check" key={item.id}>
   <input type="checkbox" checked={selected == null || selected.some(model => model.id === item.id)} onChange={event => onChange(runtime, event.target.checked ? [...(selected || catalog), item] : (selected || catalog).filter(model => model.id !== item.id))} />
   <span>{item.label}</span>
  </label>)}
 </section>;
}

