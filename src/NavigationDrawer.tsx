import { useRef, type MouseEvent } from 'react'
import { Clock3, Menu, Utensils, X } from 'lucide-react'

export function NavigationDrawer({meals,navigate}:{
  meals:boolean, navigate:(event:MouseEvent<HTMLAnchorElement>)=>void
}) {
  const drawer = useRef<HTMLDialogElement>(null)
  return <>
    <button className="icon-button" aria-label="Open navigation" aria-haspopup="dialog"
      onClick={() => drawer.current?.showModal()}><Menu size={22}/></button>
    <dialog ref={drawer} className="drawer" aria-label="Navigation"
      onClick={event => { if(event.target === event.currentTarget) drawer.current?.close() }}>
      <nav>
        <div>Trackers<button className="icon-button" aria-label="Close navigation"
          onClick={() => drawer.current?.close()}><X size={20}/></button></div>
        {([[ '/', 'Time Track', Clock3 ],[ '/meals', 'Meal Track', Utensils ]] as const).map(([path,name,Icon]) =>
          <a key={path} href={path} aria-current={(path==='/meals')===meals ? 'page':undefined}
            onClick={event => {drawer.current?.close(); navigate(event)}}>
            <Icon size={19}/>{name}
          </a>)}
      </nav>
    </dialog>
  </>
}
