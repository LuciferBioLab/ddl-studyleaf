"""Owner's local two-field console. Cloud and Drop credentials stay on this computer."""
import os,threading,queue,tkinter as tk
from tkinter import ttk,messagebox,filedialog
import webbrowser
import onboard,drop
from entries import URL

class Connect:
    def __init__(self,root):
        self.root=root;self.busy=False;self.jobs=queue.Queue();self.questions=queue.Queue()
        root.title('复习室 · 接入新科目');root.resizable(False,False);root.configure(bg='#f1f6f3')
        self.url=tk.StringVar();self.name=tk.StringVar();self.note=tk.StringVar(value='只支持本人账号和已核验模板。原始 ZIP 请留在本机。')
        pane=tk.Frame(root,bg='#f1f6f3',padx=28,pady=22);pane.pack()
        def txt(label,size=10,bold=False,**kw):
            obj=tk.Label(pane,text=label,bg='#f1f6f3',fg='#173f38',font=('Microsoft YaHei UI',size,'bold' if bold else 'normal'),anchor='w',justify='left',**kw);obj.pack(fill='x',pady=(6,4));return obj
        txt('接入新科目',16,True);txt('粘贴原链接，填写发码时显示的科目名。')
        fields=[]
        for title,var in [('花生壳 Drop 链接',self.url),('科目名称',self.name)]:
            txt(title,10,True);f=tk.Entry(pane,textvariable=var,width=43,font=('Microsoft YaHei UI',11),bd=0,highlightthickness=1,highlightbackground='#bfcec9',highlightcolor='#087366');f.pack(fill='x',ipady=8,pady=(0,6));fields.append(f)
        self.fields=fields;fields[0].focus_set()
        self.buttons=[]
        def button(parent,text,fn,primary=False):
            b=tk.Button(parent,text=text,command=fn,bd=0,cursor='hand2',pady=9,font=('Microsoft YaHei UI',10,'bold' if primary else 'normal'),bg='#09675d' if primary else 'white',fg='white' if primary else '#09675d');self.buttons.append(b);return b
        self.start_button=button(pane,'核对并接入',self.begin,True);self.start_button.pack(fill='x',pady=(10,4))
        row=tk.Frame(pane,bg='#f1f6f3');row.pack(fill='x',pady=4)
        button(row,'清空，接入另一科',self.clear).pack(side='left',expand=True,fill='x',padx=(0,3))
        button(row,'打开网页管理台',lambda:webbrowser.open(URL+'admin')).pack(side='right',expand=True,fill='x',padx=(3,0))
        self.bar=ttk.Progressbar(pane,mode='indeterminate');self.bar.pack(fill='x',pady=(15,4))
        txt('',textvariable=self.note,wraplength=400,height=3)
        root.protocol('WM_DELETE_WINDOW',self.close)
    def clear(self):
        self.url.set('');self.name.set('');self.note.set('自动匹配本机 ZIP，找不到时才需要选择文件。');self.fields[0].focus_set()
    def close(self):
        if self.busy:messagebox.showinfo('正在核验','请等本次操作结束后再关闭。',parent=self.root)
        else:self.root.destroy()
    def lock(self,locked):
        self.busy=locked
        for item in self.fields+self.buttons:item.config(state='disabled' if locked else 'normal')
        if locked:self.bar.start(15)
        else:self.bar.stop()
    def ask(self,op,text=''):
        self.jobs.put((op,text));return self.questions.get()
    def begin(self):
        if self.busy:return
        url,name=self.url.get().strip(),self.name.get().strip()
        try:onboard.target(url,name)
        except ValueError as err:messagebox.showwarning('请核对输入',str(err),parent=self.root);return
        self.lock(True);self.note.set('正在检查花生壳登录状态…')
        def worker():
            try:
                if not drop.logged_in():
                    drop.login()
                    if not self.ask('auth','请在刚打开的花生壳官方页面完成登录，然后点「确定」继续。\n请勿把授权网址、密码或验证码发给他人。'):
                        self.jobs.put(('done',None));return
                result=onboard.run(url,name,progress=lambda s:self.jobs.put(('progress',s)),select_zip=lambda:self.ask('zip'),confirm=lambda s:self.ask('confirm',s))
                self.jobs.put(('done',result))
            except (RuntimeError,ValueError) as err:
                self.jobs.put(('error',str(err)[:230]))
            except Exception:
                self.jobs.put(('error','未能确认结果。请检查网络、原始 ZIP 和账号状态。重新核对同一链接即可，不要往花生壳重新上传题库。'))
        threading.Thread(target=worker,daemon=True).start();self.root.after(80,self.poll)
    def poll(self):
        while not self.jobs.empty():
            op,text=self.jobs.get_nowait()
            if op=='progress':self.note.set(text)
            elif op=='zip':self.questions.put(filedialog.askopenfilename(parent=self.root,title='选择与该链接完全相同的 Drop 原始 ZIP',filetypes=[('Drop 资料包','*.zip')]))
            elif op in ('confirm','auth'):
                self.questions.put(messagebox.askokcancel('确认接入' if op=='confirm' else '登录花生壳',text,parent=self.root))
            else:
                self.lock(False)
                if op=='error':
                    if 'CLI' in text or '登录和网络' in text:text+='\n腾讯云登录过期时，请双击「登录腾讯云.cmd」，然后重试。'
                    self.note.set('未确认接入成功，请按提示核对。');messagebox.showwarning('需要核对',text,parent=self.root)
                elif text:
                    self.note.set(text.splitlines()[0]);messagebox.showinfo('接入成功',text,parent=self.root)
                else:self.note.set('已取消，未切换原链接。')
                return
        self.root.after(100,self.poll)

if __name__=='__main__':
    os.environ.update(CI='1',NO_UPDATE_NOTIFIER='1')
    root=tk.Tk();Connect(root);root.mainloop()
