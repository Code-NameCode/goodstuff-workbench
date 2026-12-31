import React from 'react';

export function InfoPanel({version}){
 return <section className="settings-guide"><h2>Info</h2><p><b>Goodstuff Work</b> · Version {version||'—'}</p><p>Created by Goodstuff Designs.</p><p><a href="https://goodstuffdesigns.co.za/" target="_blank" rel="noopener noreferrer">Goodstuff Designs website</a></p><p><a href="https://github.com/Code-NameCode" target="_blank" rel="noopener noreferrer">Goodstuff Designs on GitHub</a></p>
  <h3>Documentation</h3><p>Technical reference for Goodstuff Work.</p>
  <iframe title="Goodstuff Work technical documentation" src="/documentation/technical-reference.html" sandbox="allow-scripts" style={{width:'100%',height:'min(78vh, 900px)',minHeight:420,border:'1px solid var(--line)',borderRadius:8}}/>
  {typeof window.GoodstuffDevice?.checkUpdates==='function'&&<p><button className="secondary" onClick={()=>window.GoodstuffDevice.checkUpdates()}>Check Android updates</button></p>}
 </section>;
}

export function HelpPanel(){
 return <section className="settings-guide"><h2>Help</h2><p>Use the sidebar to move through your workspace. Select a project before using tools that need project files.</p>
  <h3>New Session</h3><p>Start a new chat with the New Session button. Choose a project or use No project for a standalone chat. Pick an agent and model, add a prompt, and send it. Plan mode is for planning; Auto-edit lets the agent work with its configured permissions. You can attach files, refer to project files with @, use installed skills with /, and return to earlier sessions from Recent sessions.</p>
  <h3>Pinned, Projects, and Recent sessions</h3><p>Pin a project with the pin control. It appears in Pinned with all of its sessions. Expand a section or project to view its contents. Open Projects to create a local, new, or GitHub project; edit its details and icon; open its overview; or archive it. Choose a folder color or upload a logo or photo in the project form. Recent sessions are ordered by their latest activity.</p>
  <p>Archived projects are under Workspace tools → Archived. Open an archived overview to see its details or restore it. Archiving hides its sessions and pauses future automation. Running work may finish, queued work waits, and missed schedule times are skipped.</p>
  <h3>Automations</h3><p>Create a simple schedule or an event trigger to run an agent in the background. Triggers can respond to files, cron times, webhooks, and connected email. Use the controls to run, pause, or remove them. Review results in Inbox.</p>
  <h3>Inbox</h3><p>Needs attention lists requests that still need a decision. Mark all as seen clears their attention count while leaving the requests available for review. Review or dismiss each request separately. Updates holds activity you can mark read; History keeps earlier decisions and activity.</p>
  <h3>Deep Research</h3><p>Open Deep Research above Inbox to start a general or project research run. Its planner, researcher, verifier and writer continue on the host while you work elsewhere. The sidebar shows active runs.</p>
  <h3>Workspace tools</h3><p>Home summarizes projects, sessions, and upcoming schedules. GitHub shows linked repositories and their work. Agents lists detected runtimes. Connections manages connected services. Archived holds projects you can restore.</p>
  <h3>Project workspace panel</h3><p>Open the side panel while a project is selected. Files lets you browse and edit source; Browser opens web pages and project previews; Terminal runs commands in the project folder; Changes shows diffs; Artifacts displays generated files; Activity shows run history. Pin a panel to view it beside another panel.</p>
  <h3>Settings</h3><p>Profile changes your display name and photo. Appearance controls the theme. Providers configures models and credentials. Skills manages available skills. Browser sets the default home page. Runtime shows connection status. Help is this guide, and Info shows the app version and creator links.</p>
 </section>;
}
