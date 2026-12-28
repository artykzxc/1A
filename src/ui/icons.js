import {createElement, Network, Globe, ChartNoAxesCombined, ShieldCheck, Users, Binary, Cpu, CodeXml, Sparkles, Languages,
    Maximize2, Minimize2, MapPin, X, Minus, RotateCw, Download, FileText, Volume1, Volume2, VolumeX, Palette, SlidersHorizontal,
    Link2, Unlink, Pin, ChevronLeft, Plus, NotebookPen, Camera, Paperclip, Images, ChevronRight, BookOpen, CornerUpLeft,
    Share, Snowflake, CalendarDays, GraduationCap, MessagesSquare, Info, Layers, DatabaseBackup, Clock3, Circle, CircleCheck, ListChecks, Search,
    Bell, MousePointerClick, Square, Sunrise, Sunset, Moon, ArrowLeftRight, CalendarOff, Play, CircleAlert, Save} from 'lucide';

const shapes = {
    play:Play,error:CircleAlert,save:Save,
    share:Share, winter:Snowflake, calendar:CalendarDays, exam:GraduationCap, consultation:MessagesSquare, info:Info,
    network:Network, globe:Globe, chart:ChartNoAxesCombined, shield:ShieldCheck, people:Users,
    binary:Binary, chip:Cpu, code:CodeXml, spark:Sparkles, languages:Languages,
    expand:Maximize2, collapse:Minimize2, room:MapPin, close:X, minus:Minus, rotate:RotateCw, download:Download, text:FileText,
    pin:Pin, links:Link2, unlink:Unlink, back:ChevronLeft, soft:Volume1, on:Volume2, off:VolumeX, theme:Palette, filters:SlidersHorizontal,
    add:Plus, notes:NotebookPen, photo:Camera, file:Paperclip, images:Images, today:CornerUpLeft,
    next:ChevronRight, materials:BookOpen, widgets:Layers, backup:DatabaseBackup,
    time:Clock3, open:Circle, done:CircleCheck, tasks:ListChecks, search:Search,
    notification:Bell, touch:MousePointerClick, stop:Square, sunrise:Sunrise, sunset:Sunset, moon:Moon, route:ArrowLeftRight, free:CalendarOff,
};

const glyphs={A:'network',G:'globe',ST:'chart',IB:'shield',SO:'people',TI:'binary',AV:'chip',AY:'code',DG:'spark',IY:'languages'};
export const courseIcon=code=>icon(glyphs[code]??'materials');

export function icon(name) {
    const svg = createElement(shapes[name]);
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('flow-icon');
    return svg;
}
