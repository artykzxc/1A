import {createElement, Network, Globe, ChartNoAxesCombined, ShieldCheck, Users, Binary, Cpu, CodeXml, Sparkles, Languages,
    Maximize2, Minimize2, MapPin, X, Minus, RotateCw, Download, FileText, Volume1, Volume2, VolumeX, Palette, SlidersHorizontal,
    Link2, Unlink, Pin, ChevronLeft, Plus, NotebookPen, Camera, Paperclip, Images, ChevronRight, BookOpen,
    Share, Snowflake, CalendarDays, GraduationCap, MessagesSquare, Info, Layers, DatabaseBackup, Clock3, Circle, CircleCheck, ListChecks, Search} from 'lucide';

const shapes = {
    share:Share, winter:Snowflake, calendar:CalendarDays, exam:GraduationCap, consultation:MessagesSquare, info:Info,
    network:Network, globe:Globe, chart:ChartNoAxesCombined, shield:ShieldCheck, people:Users,
    binary:Binary, chip:Cpu, code:CodeXml, spark:Sparkles, languages:Languages,
    expand:Maximize2, collapse:Minimize2, room:MapPin, close:X, minus:Minus, rotate:RotateCw, download:Download, text:FileText,
    pin:Pin, links:Link2, unlink:Unlink, back:ChevronLeft, soft:Volume1, on:Volume2, off:VolumeX, theme:Palette, filters:SlidersHorizontal,
    add:Plus, notes:NotebookPen, photo:Camera, file:Paperclip, images:Images,
    next:ChevronRight, materials:BookOpen, widgets:Layers, backup:DatabaseBackup,
    time:Clock3, open:Circle, done:CircleCheck, tasks:ListChecks, search:Search,
};

export function icon(name) {
    const svg = createElement(shapes[name]);
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('flow-icon');
    return svg;
}
