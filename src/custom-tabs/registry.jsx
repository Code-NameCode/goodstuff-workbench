import {PanelsTopLeft,ListChecks,FileText,Star,ChartNoAxesColumn,Layers,Flag,Lightbulb} from 'lucide-react';
import Whiteboard from './Whiteboard.jsx';
import TodoList from './TodoList.jsx';
export const tabIcons={whiteboard:PanelsTopLeft,todo:ListChecks,notes:FileText,star:Star,chart:ChartNoAxesColumn,layers:Layers,flag:Flag,lightbulb:Lightbulb};
export const tabRegistry={
 whiteboard:{label:'Whiteboard',icon:'whiteboard',render:Whiteboard},
 todo:{label:'To-Do List',icon:'todo',render:TodoList}
};
