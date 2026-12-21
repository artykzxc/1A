import {createElement, Volume1, Volume2, VolumeX, Palette, SlidersHorizontal,
    Link2, Unlink, Pin, ChevronLeft, Plus, NotebookPen, Camera, Paperclip, Images, ChevronRight, BookOpen,
    Layers, DatabaseBackup, Clock3, Circle, CircleCheck, ListChecks, Search} from 'lucide';

const shapes = {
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
