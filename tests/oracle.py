"""Independent reference values for Evidence Bench, in 40-digit arithmetic.
Written separately from engine.js/tools.js; uses different algorithms where possible.
Usage: python oracle.py SHARD NSHARDS OUTFILE   (needs mpmath)"""
import sys, json, random
from mpmath import mp, mpf, sqrt, log, exp, pi, erfinv, erfc, betainc, gammainc, gamma, findroot
mp.dps = 40
shard, nsh, outp = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
rnd = random.Random(20261231)
F = mpf
def q(p): return sqrt(2)*erfinv(2*F(p)-1)
def z2(a): return q(1-F(a)/2)
def pz(z): return erfc(abs(F(z))/sqrt(2))
def pt(t, df):
    t, df = F(t), F(df)
    return betainc(df/2, F(1)/2, 0, df/(df+t*t), regularized=True)
_c = {}
def t2(a, df):
    k = (str(a), str(df))
    if k not in _c:
        a, df = F(a), F(df)
        g = lambda t: log(pt(t, df)) - log(a)
        lo, hi = F('1e-12'), F(2)
        while g(hi) > 0: hi *= 2
        _c[k] = findroot(g, (lo, hi), solver='anderson', tol=1e-25, maxsteps=400)
    return _c[k]
def pchi(x, df): return gammainc(F(df)/2, F(x)/2, mp.inf, regularized=True)
cases = []; idx = 0
def add(tool, opts, rows, fn):
    """fn is evaluated only for this shard"""
    global idx
    idx += 1
    if idx % nsh != shard: return
    e = fn()
    cases.append(dict(tool=tool, opts=opts, rows=rows, expect={k: (None if v is None else mp.nstr(F(v), 20)) for k, v in e.items()}))
R = lambda a, b, d=3: str(round(rnd.uniform(a, b), d))
I = lambda a, b: str(rnd.randint(a, b))
lvls = [90, 95, 99]
def xi(n): return 2*q((F(n)-F('0.375'))/(F(n)+F('0.25')))
def eta(n): return 2*q((F('0.75')*F(n)-F('0.125'))/(F(n)+F('0.25')))
def J(df): df=F(df); return gamma(df/2)/(sqrt(df/2)*gamma((df-1)/2))
NREP = 40
for rep in range(NREP):
    n = I(5, 900) if rep % 3 else I(5, 25); fn = F(n)
    five = sorted(rnd.uniform(-20, 200) for _ in range(5)); five = [str(round(x, 2)) for x in five]
    if len(set(five)) < 5: continue
    a, q1, m, q3, b = map(F, five)
    for mm in ('luo', 'wan'):
        def f(mm=mm, n=n, fn=fn, q1=q1, m=m, q3=q3):
            w = F('0.7')+F('0.39')/fn
            mean = w*(q1+q3)/2+(1-w)*m if mm == 'luo' else (q1+m+q3)/3
            sd = (q3-q1)/eta(n); return dict(mean=mean, sd=sd, se=sd/sqrt(fn))
        add('median-iqr', dict(mm=mm), [dict(q1=five[1], m=five[2], q3=five[3], n=n)], f)
    for mm in ('opt', 'wan'):
        def f(mm=mm, n=n, fn=fn, a=a, m=m, b=b):
            w = 4/(4+fn**F('0.75')); mean = w*(a+b)/2+(1-w)*m if mm == 'opt' else (a+2*m+b)/4
            return dict(mean=mean, sd=(b-a)/xi(n))
        add('median-range', dict(mm=mm), [dict(a=five[0], m=five[2], b=five[4], n=n)], f)
        def f(mm=mm, n=n, fn=fn, a=a, q1=q1, m=m, q3=q3, b=b):
            if mm == 'wan':
                return dict(mean=(a+2*q1+2*m+2*q3+b)/8, sd=((b-a)/xi(n)+(q3-q1)/eta(n))/2)
            w1 = F('2.2')/(F('2.2')+fn**F('0.75')); w2 = F('0.7')-F('0.72')/fn**F('0.55')
            # shortcut form (eq. 11 of Shi 2020), algebraically different from the site's code
            th1 = (2+F('0.14')*fn**F('0.6'))*xi(n)/2; th2 = (2+2/(F('0.07')*fn**F('0.6')))*eta(n)/2
            return dict(mean=w1*(a+b)/2+w2*(q1+q3)/2+(1-w1-w2)*m, sd=(b-a)/th1+(q3-q1)/th2)
        add('median-range', dict(mm=mm), [dict(a=five[0], q1=five[1], m=five[2], q3=five[3], b=five[4], n=n)], f)
    s = R(.01, 50); 
    add('iqr-sd', {}, [dict(q=s, n=n)], lambda s=s, n=n: dict(sd=F(s)/eta(n)))
    add('range-sd', {}, [dict(a=five[0], b=five[4], n=n)], lambda a=a, b=b, n=n: dict(sd=(b-a)/xi(n)))
    add('se-sd', {}, [dict(se=s, n=n)], lambda s=s, n=n: dict(sd=F(s)*sqrt(F(n)), var=F(s)**2*F(n)))
    add('sd-se', {}, [dict(sd=s, n=n)], lambda s=s, n=n: dict(se=F(s)/sqrt(F(n))))
    L = lvls[rep % 3]; al = 1-F(L)/100
    lo = R(-50, 50); hi = str(round(float(lo)+rnd.uniform(.1, 20), 3)); n1, n2 = I(2, 150), I(2, 150)
    for d in 'tz':
        def f(d=d, lo=lo, hi=hi, n=n, al=al):
            c = t2(al, int(n)-1) if d == 't' else z2(al); se = (F(hi)-F(lo))/(2*c)
            return dict(mean=(F(lo)+F(hi))/2, se=se, sd=se*sqrt(F(n)))
        add('ci-sd', dict(level=L, dist=d), [dict(lo=lo, hi=hi, n=n)], f)
        def f(d=d, lo=lo, hi=hi, n1=n1, n2=n2, al=al):
            c = t2(al, int(n1)+int(n2)-2) if d == 't' else z2(al); se = (F(hi)-F(lo))/(2*c)
            return dict(md=(F(lo)+F(hi))/2, se=se, sd=se*sqrt(F(n1)*F(n2)/(F(n1)+F(n2))))
        add('ci-sd-two', dict(level=L, dist=d), [dict(lo=lo, hi=hi, n1=n1, n2=n2)], f)
    p = str(10**rnd.uniform(-9, -.05)); m1, m2 = R(0, 50), R(51, 90)
    def f(p=p, m1=m1, m2=m2, n1=n1, n2=n2):
        t = t2(p, int(n1)+int(n2)-2); se = (F(m2)-F(m1))/t
        return dict(t=-t, se=se, sd=se*sqrt(F(n1)*F(n2)/(F(n1)+F(n2))))
    add('p-sd', {}, [dict(m1=m1, m2=m2, n1=n1, n2=n2, p=p)], f)
    xs = [R(-5, 60) for _ in range(rnd.randint(2, 40))]
    def f(xs=xs):
        x = [F(v) for v in xs]; k = len(x); mu = sum(x)/k
        # pairwise-difference variance: different route from the site's code
        v = sum((x[i]-x[j])**2 for i in range(k) for j in range(i))/(k*(k-1)); se = sqrt(v/k); so = sorted(x)
        e = dict(n=k, mean=mu, sd=sqrt(v), var=v, se=se, sum=sum(x), min=so[0], max=so[-1], med=so[k//2] if k % 2 else (so[k//2-1]+so[k//2])/2)
        for l in lvls:
            h = t2(1-F(l)/100, k-1)*se; e['l%d' % l] = mu-h; e['u%d' % l] = mu+h
        return e
    add('raw-data', {}, [dict(x=' '.join(xs))], f)
    ls, df = R(-9, 9), I(3, 800)
    add('lsm', dict(level=L), [dict(m=ls, se=s, n=n)], lambda ls=ls, s=s, n=n, al=al: dict(mean=ls, sd=F(s)*sqrt(F(n)), lo=F(ls)-t2(al, int(n)-1)*F(s), hi=F(ls)+t2(al, int(n)-1)*F(s)))
    add('lsm-adjusted', dict(level=L), [dict(m=ls, se=s, n=n, df=df)], lambda ls=ls, s=s, n=n, df=df, al=al: dict(sd=F(s)*sqrt(F(n)), t=F(ls)/F(s), p=pt(F(ls)/F(s), df), lo=F(ls)-t2(al, df)*F(s), hi=F(ls)+t2(al, df)*F(s)))
    # change / final / correlation: a consistent triangle of SDs
    s1, s2, r = R(1, 20), R(1, 20), R(-.6, .97, 2)
    cs = lambda a, b, r: sqrt((F(a)-F(b))**2+2*F(a)*F(b)*(1-F(r)))
    add('change-score', {}, [dict(m1=m1, s1=s1, m2=m2, s2=s2, r=r, n=n)], lambda m1=m1, m2=m2, s1=s1, s2=s2, r=r, n=n: dict(mean=F(m2)-F(m1), sd=cs(s1, s2, r), se=cs(s1, s2, r)/sqrt(F(n)), s25=cs(s1, s2, '.25'), s50=cs(s1, s2, '.5'), s75=cs(s1, s2, '.75')))
    sc = str(round(float(cs(s1, s2, r)), 3))
    if abs((F(s1)**2+F(s2)**2-F(sc)**2)/(2*F(s1)*F(s2))) < 1:
        add('correlation', {}, [dict(s1=s1, s2=s2, sc=sc)], lambda s1=s1, s2=s2, sc=sc: dict(r=(F(s1)**2+F(s2)**2-F(sc)**2)/(2*F(s1)*F(s2))))
    big = str(round(float(s1)*rnd.uniform(1.01, 2.5), 3))
    # law of cosines: solve numerically for the final SD
    add('final-score', dict(rt='bf'), [dict(mb=m1, sb=s1, mc=ls, sc=big, r=r)], lambda s1=s1, big=big, r=r, m1=m1, ls=ls: dict(mean=F(m1)+F(ls), alt=None, sd=findroot(lambda x: F(s1)**2+x*x-2*F(r)*F(s1)*x-F(big)**2, (F(0), F(s1)+F(big)+1), solver='anderson', tol=1e-30, maxsteps=500)))
    add('final-score', dict(rt='bc'), [dict(mb=m1, sb=s1, mc=ls, sc=big, r=r)], lambda s1=s1, big=big, r=r: dict(sd=cs(s1, big, -F(r))))
    B, sb, pc, sp = R(5, 200), R(1, 30), R(-60, 60), R(1, 40)
    add('percent-change', dict(dir='abs', **{'def': 'ind'}, sdm='fix'), [dict(b=B, c=pc, sc=sp)], lambda B=B, pc=pc, sp=sp: dict(mean=F(B)*F(pc)/100, sd=F(B)*F(sp)/100, fin=F(B)*(1+F(pc)/100)))
    # E[(XY)^2] - E[XY]^2 for independent X, Y
    add('percent-change', dict(dir='abs', **{'def': 'ind'}, sdm='var'), [dict(b=B, sb=sb, c=pc, sc=sp)], lambda B=B, sb=sb, pc=pc, sp=sp: dict(sd=sqrt((F(B)**2+F(sb)**2)*(F(pc)**2+F(sp)**2)-(F(B)*F(pc))**2)/100))
    add('percent-change', dict(dir='pct', **{'def': 'grp'}), [dict(b=B, c=pc, sc=sp)], lambda B=B, pc=pc, sp=sp: dict(mean=100*F(pc)/F(B), sd=100*F(sp)/F(B), fin=F(B)+F(pc)))
    add('percent-change', dict(dir='abs', **{'def': 'pp'}), [dict(b=B, c=pc, sc=sp)], lambda B=B, pc=pc, sp=sp: dict(mean=pc, sd=sp, fin=F(B)+F(pc)))
    k = rnd.randint(2, 6)
    gr = [dict(study='S', mean=R(0, 40), sd=R(.5, 9), n=I(2, 90)) for _ in range(k)]
    def f(gr=gr):  # sequential two-group merging, as the Handbook describes
        N, M, V = F(gr[0]['n']), F(gr[0]['mean']), F(gr[0]['sd'])**2
        for x in gr[1:]:
            n2_, m2_, v2_ = F(x['n']), F(x['mean']), F(x['sd'])**2; T = N+n2_
            V = ((N-1)*V+(n2_-1)*v2_+N*n2_/T*(M-m2_)**2)/(T-1); M = (N*M+n2_*m2_)/T; N = T
        return dict(n=N, mean=M, sd=sqrt(V), se=sqrt(V/N))
    add('combine-groups', {}, gr, f)
    same = [dict(x, n=n) for x in gr]; rr = R(-.15, .95, 2)
    def comp(gr, r, avg):
        r = F(r); sds = [F(x['sd']) for x in gr]; S_ = sum(sds); Q_ = sum(x*x for x in sds)
        v = (1-r)*Q_+r*S_**2; d = len(gr) if avg else 1
        return sum(F(x['mean']) for x in gr)/d, (sqrt(v)/d if v >= 0 else None)
    if comp(gr, rr, False)[1] is not None:
        for tid, av in (('combine-subscales', False), ('average-sites', True)):
            add(tid, dict(r=rr), same, lambda gr=gr, rr=rr, av=av: dict(mean=comp(gr, rr, av)[0], sd=comp(gr, rr, av)[1], s25=comp(gr, '.25', av)[1], s50=comp(gr, '.5', av)[1], s75=comp(gr, '.75', av)[1]))
    def f(m1=m1, m2=m2, s1=s1, s2=s2, n1=n1, n2=n2, al=al):
        A, B_ = F(n1), F(n2); sp = sqrt(((A-1)*F(s1)**2+(B_-1)*F(s2)**2)/(A+B_-2)); d = (F(m1)-F(m2))/sp; j = J(A+B_-2)
        se = j*sqrt(1/A+1/B_+d*d/(2*(A+B_))); return dict(d=d, g=j*d, seg=se, lo=j*d-z2(al)*se, hi=j*d+z2(al)*se, r=d/sqrt(d*d+(A+B_)*(1/A+1/B_)), sp=sp)
    add('means-smd', dict(level=L), [dict(m1=m1, s1=s1, n1=n1, m2=m2, s2=s2, n2=n2)], f)
    t = R(-6, 6); dfi = int(n1)+int(n2)-2
    add('t-smd', dict(des='ind'), [dict(t=t, df=str(dfi), n1=n1, n2=n2)], lambda t=t, dfi=dfi, n1=n1, n2=n2: dict(d=F(t)*sqrt((F(n1)+F(n2))/(F(n1)*F(n2))), g=J(dfi)*F(t)*sqrt((F(n1)+F(n2))/(F(n1)*F(n2))), r=F(t)/sqrt(F(t)**2+dfi)))
    add('t-smd', dict(des='ind'), [dict(t=t, df=str(2*int(n1)))], lambda t=t, n1=n1: dict(d=F(t)*sqrt(2/F(int(n1)+1))))
    add('t-smd', dict(des='pair'), [dict(t=t, df=n1, r='0.6')], lambda t=t, n1=n1: dict(d=F(t)/sqrt(F(n1)+1), drm=F(t)/sqrt(F(n1)+1)*sqrt(F('0.8'))))
    est = rnd.uniform(.15, 6); w_ = rnd.uniform(.05, .9); E, lo, hi = [str(round(x, 4)) for x in (est, est*2.718281828**-w_, est*2.718281828**w_)]
    se = lambda lo=lo, hi=hi, al=al: log(F(hi)/F(lo))/(2*z2(al))
    row = dict(est=E, lo=lo, hi=hi)
    add('log-se', dict(level=L), [row], lambda E=E, se=se: dict(log=log(F(E)), se=se(), var=se()**2, p=pz(log(F(E))/se())))
    add('or-smd', dict(level=L), [row], lambda E=E, lo=lo, hi=hi, se=se: dict(d=log(F(E))*sqrt(3)/pi, se=se()*sqrt(3)/pi, lo=log(F(lo))*sqrt(3)/pi, hi=log(F(hi))*sqrt(3)/pi))
    p0 = R(.5, 95, 2); P0 = F(p0)/100
    # via odds, and via survival, rather than the closed forms used on the site
    ro = lambda o, p: (o*p/(1-p))/(1+o*p/(1-p))/p
    rh = lambda h, p: (1-exp(h*log(1-p)))/p
    for tid, fx in (('or-rr', ro), ('hr-rr', rh)):
        add(tid, dict(how='exact'), [dict(row, p0=p0)], lambda fx=fx, E=E, lo=lo, hi=hi, P0=P0: dict(est=fx(F(E), P0), lo=fx(F(lo), P0), hi=fx(F(hi), P0)))
        add(tid, dict(how='rare'), [row], lambda E=E, lo=lo, hi=hi: dict(est=E, lo=lo, hi=hi))
        def f(fx=fx, E=E, lo=lo, hi=hi):
            pts = [F('.2')+F(i)*F('.02') for i in range(21)]; g_ = lambda x: [fx(F(x), p) for p in pts]
            return dict(b1=min(g_(E)), b2=max(g_(E)), est=sqrt(min(g_(E))*max(g_(E))), lo=min(g_(lo)), hi=max(g_(hi)))
        add(tid, dict(how='range', L='20', U='60'), [row], f)
    add('or-rr', dict(how='common'), [row], lambda E=E, lo=lo: dict(est=F(E)**F('.5'), lo=F(lo)**F('.5')))
    hc = lambda h: (1-exp(-log(F(2))*sqrt(h)))/(1-exp(-log(F(2))/sqrt(h)))
    add('hr-rr', dict(how='common'), [row], lambda E=E, hi=hi: dict(est=hc(F(E)), hi=hc(F(hi))))
    def f(E=E, p=p, al=al):
        l = log(F(E)); z = z2(p); s_ = abs(l)/z; return dict(log=l, se=s_, lo=exp(l-z2(al)*s_), hi=exp(l+z2(al)*s_))
    add('p-ci', dict(level=L), [dict(est=E, p=p)], f)
    N1, N2 = rnd.randint(5, 600), rnd.randint(5, 600); a_, c_ = (rnd.randint(1, N1-1), rnd.randint(1, N2-1)) if rep % 5 else (0, rnd.randint(1, N2-1))
    row = dict(a=str(a_), n1=str(N1), c=str(c_), n2=str(N2))
    def cells(a_=a_, c_=c_, N1=N1, N2=N2):
        x = [F(a_), F(N1-a_), F(c_), F(N2-c_)]; return [i+F('.5') for i in x] if a_ == 0 else x
    def rat(l, s_, al): return dict(est=exp(l), log=l, se=s_, z=l/s_, p=pz(l/s_), lo=exp(l-z2(al)*s_), hi=exp(l+z2(al)*s_))
    def f(cells=cells, al=al):
        a, b, c, d = cells(); return rat(log(a)-log(b)-log(c)+log(d), sqrt(1/a+1/b+1/c+1/d), al)
    add('odds-ratio', dict(level=L), [row], f)
    def f(cells=cells, al=al):
        a, b, c, d = cells(); return rat(log(a/(a+b))-log(c/(c+d)), sqrt(b/(a*(a+b))+d/(c*(c+d))), al)
    add('risk-ratio', dict(level=L), [row], f)
    def f(a_=a_, c_=c_, N1=N1, N2=N2, al=al):
        p1, p2 = F(a_)/N1, F(c_)/N2; s_ = sqrt(p1*(1-p1)/N1+p2*(1-p2)/N2); z = z2(al); rd = p1-p2
        def wil(p, n):  # roots of the score equation (p-x)^2 = z^2 x(1-x)/n
            A, B_, C_ = 1+z*z/n, -(2*p+z*z/n), p*p; D = sqrt(B_*B_-4*A*C_); return (-B_-D)/(2*A), (-B_+D)/(2*A)
        l1, u1 = wil(p1, N1); l2, u2 = wil(p2, N2)
        return dict(rd=rd, se=s_, lo=rd-z*s_, hi=rd+z*s_, p=pz(rd/s_), nl=rd-sqrt((p1-l1)**2+(u2-p2)**2), nh=rd+sqrt((u1-p1)**2+(p2-l2)**2), nnt=1/abs(rd) if rd else None)
    add('risk-difference', dict(level=L), [row], f)
    # diagnostic: start from a true table, report its accuracy, ask for the table back
    TP, FN, TN, FP = [rnd.randint(3, 400) for _ in range(4)]; D, H = TP+FN, TN+FP
    pr = lambda x: '%.6f' % (100*x)
    tab = dict(tp=TP, fn=FN, tn=TN, fp=FP)
    add('confusion', dict(by='prev'), [dict(se=pr(TP/D), sp=pr(TN/H), n=str(D+H), prev=pr(D/(D+H)))], lambda tab=tab: tab)
    add('confusion', dict(by='ppv'), [dict(se=pr(TP/D), sp=pr(TN/H), n=str(D+H), ppv=pr(TP/(TP+FP)))], lambda tab=tab: tab)
    add('confusion', dict(by='n'), [dict(se=pr(TP/D), sp=pr(TN/H), d=str(D), h=str(H))], lambda tab=tab: tab)
    add('auc-point', {}, [dict(tp=str(TP), fn=str(FN), fp=str(FP), tn=str(TN))], lambda TP=TP, FN=FN, FP=FP, TN=TN: dict(auc=(F(TP)/(TP+FN)+F(TN)/(TN+FP))/2, acc=100*F(TP+TN)/(TP+TN+FP+FN)))
    A = R(.52, .985, 3)
    def f(A=A, D=D, H=H, al=al):
        A = F(A); v = (A*(1-A)+(D-1)*(A/(2-A)-A*A)+(H-1)*(2*A*A/(1+A)-A*A))/(D*H); s_ = sqrt(v); z = z2(al); o = A/(1-A); g_ = exp(z*s_/(A*(1-A)))
        return dict(se=s_, var=v, lo=max(0, A-z*s_), hi=min(1, A+z*s_), ll=o/g_/(1+o/g_), lh=o*g_/(1+o*g_))
    add('auc-se', dict(level=L), [dict(auc=A, d=str(D), h=str(H))], f)
    # meta-analysis
    k = rnd.randint(2, 14); tau = rnd.choice([0, .1, .4, 1]); rows = []
    for i in range(k):
        s_ = rnd.uniform(.05, .6); y_ = rnd.gauss(-.2, (tau**2+s_**2)**.5)
        rows.append(dict(study='T%d' % i, est=repr(round(2.718281828459045**y_, 5)), se=repr(round(s_, 4))))
    for model, est_, ci in (('fixed', 'DL', 'wald'), ('random', 'DL', 'wald'), ('random', 'REML', 'hk'), ('random', 'PM', 'hkmax')):
        def f(rows=rows, model=model, est_=est_, ci=ci, al=al, k=k):
            y = [log(F(x['est'])) for x in rows]; v = [F(x['se'])**2 for x in rows]
            mu = lambda T: sum(a/(b+T) for a, b in zip(y, v))/sum(1/(b+T) for b in v)
            QQ = lambda T: sum((a-mu(T))**2/(b+T) for a, b in zip(y, v))
            w = [1/b for b in v]; Q0 = sum(w)*sum(x*a*a for x, a in zip(w, y))-sum(x*a for x, a in zip(w, y))**2; Q0 /= sum(w)
            CC = sum(w)-sum(x*x for x in w)/sum(w); T = F(0)
            if model == 'random':
                if est_ == 'DL': T = max(F(0), (Q0-(k-1))/CC)
                elif est_ == 'PM':
                    for _ in range(400):  # Newton steps on the generalised Q
                        d_ = (QQ(T)-(k-1))/sum((a-mu(T))**2/(b+T)**2 for a, b in zip(y, v)); T = max(F(0), T+d_)
                        if abs(d_) < F(10)**-30 or T == 0: break
                else:
                    T = max(F(0), (Q0-(k-1))/CC)+F('.05')
                    for _ in range(4000):  # fixed-point form of the REML equation
                        W = [1/(b+T) for b in v]; m = mu(T); Tn = max(F(0), sum(x*x*((a-m)**2-b) for x, a, b in zip(W, y, v))/sum(x*x for x in W)+1/sum(W))
                        if abs(Tn-T) < F(10)**-22: T = Tn; break
                        T = Tn
            m = mu(T); W = sum(1/(b+T) for b in v); s_ = sqrt(1/W); c = z2(al); P_ = pz(m/s_)
            if ci != 'wald':
                h = QQ(T)/(k-1); s_ *= sqrt(max(F(1), h) if ci == 'hkmax' else h); c = t2(al, k-1); P_ = pt(m/s_, k-1)
            e = dict(est=exp(m), lo=exp(m-c*s_), hi=exp(m+c*s_), y=m, se=s_, p=P_, Q=Q0, pQ=pchi(Q0, k-1), tau2=T, I2=100*T/(T+(k-1)/CC) if model == 'random' else max(F(0), 100*(Q0-k+1)/Q0))
            if model == 'random' and k >= 3:
                h = t2(al, k-1)*sqrt(T+s_*s_); e.update(pilo=exp(m-h), pihi=exp(m+h))
            return e
        add('combine-arms' if model == 'fixed' and rep % 2 else 'meta-analysis', dict(measure='RR', model=model, tau=est_, ci=ci, level=L), rows, f)
json.dump(cases, open(outp, 'w'))
print(len(cases), 'cases')
