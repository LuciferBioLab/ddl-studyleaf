"""Recalculate the historical comparison from numbers only. No browser or network."""
from pathlib import Path
import json
from statistics import median

DATA=Path(__file__).resolve().parents[1]/'docs'/'evidence'/'timings.json'

def summarize(source):
    def mid(values):
        if len(values)!=5 or not all(type(n) is int and n>=0 for n in values):
            raise ValueError('expected 5 non-negative integer milliseconds')
        return median(values)
    for environment, groups in source.items():
        base=mid(groups['before']['readyMs'])
        for mode in ['before','cloud','after']:
            m=groups[mode]
            ready=mid(m['readyMs'])
            activation=mid(m['activationMs']) if mode!='before' else None
            yield (environment,mode,ready,ready-base,mid(m['openMs']),mid(m['answerMs']),activation,
                   None if mode!='after' else ready-base<=300)

if __name__=='__main__':
    rows=list(summarize(json.loads(DATA.read_text('utf8'))))
    print('browser,route,readyMs,deltaMs,openMs,answerMs,activationMs,entryDeltaWithin300ms')
    for row in rows:print(','.join('' if x is None else str(x) for x in row))
