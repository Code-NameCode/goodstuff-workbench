import React from 'react';
import {Folder} from 'lucide-react';

export default function ProjectIcon({project,size=16}){
 const appearance=project?.appearance;
 if(appearance?.type==='image')return <img className="project-logo" width={size} height={size} src={'/api/projects/logo?id='+encodeURIComponent(project.id)+'&v='+encodeURIComponent(appearance.version||0)} alt=""/>;
 return <Folder size={size} style={appearance?.type==='color'?{color:appearance.color}:undefined} aria-hidden="true"/>;
}
