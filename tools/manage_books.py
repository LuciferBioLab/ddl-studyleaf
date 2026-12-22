"""Single-subject interactive publisher. Uses the current Windows user's existing cloud login."""
import sys,tkinter as tk
from tkinter import filedialog,messagebox,simpledialog
from subjects import SUBJECTS
from publish import Library

def run():
    rollback='--rollback' in sys.argv;title='回滚复习资料' if rollback else '更新复习资料'
    root=tk.Tk();root.withdraw();root.attributes('-topmost',True)
    parent={'parent':root}
    # Use the same reviewed list for updates and rollbacks. No preselected subject.
    choice=tk.StringVar(root);root.title(title);root.resizable(False,False)
    tk.Label(root,text='选择科目 · 操作云端私有资料',font=('Microsoft YaHei UI',11,'bold')).pack(padx=25,pady=15)
    for code,profile in SUBJECTS.items():
        tk.Button(root,text=profile.name,width=24,pady=6,command=lambda v=code:choice.set(v)).pack(pady=4)
    tk.Button(root,text='取消',command=lambda:choice.set('')).pack(pady=12)
    root.protocol('WM_DELETE_WINDOW',lambda:choice.set(''));root.deiconify();root.wait_variable(choice);root.withdraw()
    sub=choice.get()
    if not sub:return
    from cloud import ENV
    title+=' · '+ENV+' · '+SUBJECTS[sub].name
    source=None;version=None
    if not rollback:
        folder=messagebox.askyesnocancel(title,'是：选择完整资料目录\n否：选择 ZIP 或单个 HTML\n\n传统模板沿用配套文件；通用 HTML 请提供完整文件。',**parent)
        if folder is None:return
        source=filedialog.askdirectory(title=title,**parent) if folder else filedialog.askopenfilename(title=title,filetypes=[('原格式资料','*.zip *.html')],**parent)
        if not source:return
    print('正在核对套餐额度、私有权限及当前版本，请勿关闭此窗口。',flush=True)
    initial='--initialize' in sys.argv and not rollback
    lib=Library(sub,initialize_im_test=initial and sub=='im',initialize_gyn2=initial and sub=='gyn2')
    try:
        if rollback:
            options=[r for r in lib.rows if r['version']!=lib.old]
            if not options:raise ValueError('暂无可回滚的历史版本。')
            label='当前 '+lib.old[:12]+'\n输入要恢复的序号：\n'+'\n'.join(f"{i+1}. {r['version'][:12]}　{r['published'][:19]}" for i,r in enumerate(options[:15]))
            i=simpledialog.askinteger(title,label,minvalue=1,maxvalue=min(15,len(options)),**parent)
            if i is None:return
            version=options[i-1]['version']
        result=lib.publish(source,version,confirm=lambda text:messagebox.askokcancel(title,text,**parent))
        if result:messagebox.showinfo(title,('文件没有变化。' if result==lib.old else '已验证并发布。下次打开网页时生效。')+'\n版本：'+result[:12],**parent)
    finally:lib.close()

if __name__=='__main__':
    try:run()
    except Exception as exc:
        msg=str(exc) if isinstance(exc,(RuntimeError,ValueError)) else '请核对网络、文件格式和登录状态。'
        messagebox.showerror('未完成发布',msg[:245]+'\n未通过验收，请核对本次切换记录和当前版本。不要上传公开原包。')
        sys.exit(1)
