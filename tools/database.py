from cloud import ROOT,tcb,verify,ENV,PLAN_CREDITS
import json,sys,hashlib

def sql(q):
    d=tcb('db','execute','--sql',q)
    return [dict(zip(d['Columns'],json.loads(row))) for row in d.get('Rows') or []]

def check():
    s=verify()
    cap=PLAN_CREDITS[s['type']]
    if (s['summary']['totalCredits']!=cap or s['summary']['totalCreditsValue']>cap*0.8 or s['summary']['totalReportValue']!=0):
        raise RuntimeError('余量不足或计费记录需要检查，已停止。')
    return s

def sync():
    s=check()
    info=dict(used=s['summary']['totalCreditsValue'],cap=s['summary']['totalCredits'],start=s['cycle']['startDate'],end=s['cycle']['endDate'],expires=s['expires'])
    value=json.dumps(info).replace("'","''")
    sql(f"insert into rev_lab.usage(id,data) values(1,'{value}'::jsonb) on conflict(id) do update set sampled=now(),data=excluded.data")
    print('用量已更新：',info['used'],'/',info['cap'],'点，账单可能延迟。')
    return s

def gyn2_upgrade(query):
    """Upgrade only reviewed routines and constraints, never replay bootstrap DDL."""
    marker='-- refresh-reviewed-routines'
    if query.count(marker)!=1:raise ValueError('科目迁移模板已变更')
    updates=[]
    for source,name,old in [('02-api','review_lab_api','caf84916f075db82f3b2c401e434510a'),
                            ('05-assist','review_lab_assist','fdf9475a67473ec0ab224e6096e5d106')]:
        text=(ROOT/'db'/(source+'.sql')).read_text(encoding='utf-8')
        start=text.index('create or replace function public.'+name+'(')
        end=text.index('$body$;',start)+len('$body$;')
        definition=text[start:end]
        current=hashlib.md5(definition.split('$body$')[1].encode()).hexdigest()
        updates.append(f"""do $guard$ begin
          if (select md5(replace(prosrc,chr(13),'')) from pg_proc
              where oid='public.{name}(text,jsonb)'::regprocedure) not in ('{old}','{current}')
          then raise exception 'Unexpected {name} version'; end if;
        end; $guard$;
        {definition}""")
    return query.replace(marker,'\n'.join(updates))

def apply(name):
    if name not in ['01-init','01b-swaps','02-api','03-slots','04-admin','05-assist','06-gyn2','07-catalog','08-subjects']:raise ValueError()
    check()
    if name in ('02-api','07-catalog') and sql("select to_regclass('rev_lab.card_subjects') is not null as installed")[0]['installed']=='true':
        raise RuntimeError('已启用多科授权，不能重放旧版科目约束。')
    if name in ('05-assist','06-gyn2') and sql("select to_regclass('rev_lab.subject_catalog') is not null as installed")[0]['installed']=='true':
        raise RuntimeError('已使用动态科目目录，不能重放旧版科目约束。')
    if name=='01-init':
        row=sql("select count(*) as n from pg_namespace where nspname='rev_lab'")[0]
        if row['n']!='0':raise RuntimeError('目标已存在，禁止二次初始化')
    query=(ROOT/'db'/(name+'.sql')).read_text(encoding='utf-8')
    if name=='06-gyn2':query=gyn2_upgrade(query)
    print('SQL length',len(query))
    sql(query);print(name,'OK')
if __name__=='__main__':
    print('目标环境',ENV, '将修改数据库：',sys.argv[1:] or ['用量记录'])
    if input('完成独立备份后输入环境 ID 确认：')!=ENV:sys.exit(1)
    if len(sys.argv)==1:sync()
    else:apply(sys.argv[1])
