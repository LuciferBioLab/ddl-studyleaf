"""Local-only management helper. Opens the test site on explicit user clicks only."""
import sys, webbrowser, tkinter as tk, threading, queue
from pathlib import Path
from vault import ticket
from entries import URL

def show():
    root=tk.Tk();root.title('复习室 · 本机管理工具');root.configure(bg='#f1f6f3');root.resizable(False,False)
    pane=tk.Frame(root,padx=26,pady=22,bg='#f1f6f3');pane.pack();out=tk.StringVar();status=tk.StringVar(value='管理口令短时有效，每次仅限使用一次。')
    bg='#f1f6f3';font=('Microsoft YaHei UI',10);index=[0];jobs=queue.Queue();buttons=[]
    def label(text,sz=10):tk.Label(pane,text=text,font=(font[0],sz,'bold'),bg=bg,fg='#153835',anchor='w').pack(fill='x',pady=(5,8))
    label('复习室　·　管理工具',15)
    def copy(value,address,message):
        index[0]+=1;out.set(value);status.set(message);root.clipboard_clear();root.clipboard_append(value);root.after(110000,expire,index[0]);webbrowser.open(address)
    def expire(n):
        if n==index[0]:out.set('');status.set('口令显示已清空。请勿转发管理口令。')
    def task(name,fn):
        if name=='usage':
            from tkinter import messagebox
            if not messagebox.askokcancel('写入用量',URL+' 将刷新数据库用量记录，确认？'):return
        for b in buttons:b.configure(state=tk.DISABLED)
        status.set('请稍候…');out.set('')
        def work():
            try:jobs.put((name,fn()))
            except ValueError as e:jobs.put(('error',str(e) if str(e).startswith('本机未') else '未能验证本机，请检查环境。'))
            except Exception:jobs.put(('error','暂时无法操作，请检查网络、本机账户和当前环境密钥。'))
        threading.Thread(target=work,daemon=True).start();root.after(120,finish)
    def finish():
        try:name,d=jobs.get_nowait()
        except queue.Empty:root.after(120,finish);return
        for b in buttons:b.configure(state=tk.NORMAL)
        if name=='admin':copy(d,URL+'admin','管理口令已复制。在后台按 Ctrl + V 粘贴，仅限本人使用。')
        elif name=='usage':status.set('已同步：'+str(d['summary']['totalCreditsValue'])+' / '+str(d['summary']['totalCredits'])+' 点，账单可能延迟。请刷新后台。')
        else:status.set(d)
    def sync():
        from database import sync as refresh
        return refresh()
    def connect():
        import subprocess
        subprocess.Popen([sys.executable,'-B','-X','utf8',str(Path(__file__).with_name('connect_ui.py'))])
    for text,name,fn in [('打开管理后台　·　复制一次性口令','admin',ticket),('接入新科目　·　Drop 链接＋名称','connect',connect),('同步云用量','usage',sync)]:
        b=tk.Button(pane,text=text,font=font,bg='#09675d' if name=='admin' else 'white',fg='white' if name=='admin' else '#16534a',bd=0,pady=10,command=fn if name=='connect' else lambda n=name,f=fn:task(n,f));b.pack(fill='x',pady=4);buttons.append(b)
    tk.Entry(pane,textvariable=out,state='readonly',font=('Consolas',13),justify='center',width=41,readonlybackground='white',borderwidth=0).pack(fill='x',pady=12,ipady=6)
    tk.Label(pane,textvariable=status,font=font,fg='#17584f',bg=bg,wraplength=410,justify='left').pack(anchor='w')
    tk.Label(pane,text='请勿分享本机账户或口令。使用后请清理剪贴板。',font=(font[0],9),fg='#536967',bg=bg,justify='left').pack(anchor='w',pady=(12,0))
    root.mainloop()
if __name__=='__main__':show()
