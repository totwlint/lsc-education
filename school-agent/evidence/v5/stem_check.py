"""Bounded arithmetic verification. No execution of downloaded strings."""
import ast, re
from fractions import Fraction

def parse(x):
    x=re.sub(r'[$\s~]|\\(?:left|right|,|!|;)|\{\}', '', x)
    x=x.replace(r'\times','*').replace(r'\div','/').replace('÷','/').replace('×','*')
    x=x.replace('−','-').replace('＋','+').replace('－','-').replace('（','(').replace('）',')')
    for _ in range(4):
        x=re.sub(r'\\d?frac\{([^{}]+)\}\{([^{}]+)\}',r'((\1)/(\2))',x)
    x=x.replace('{','(').replace('}',')').replace('^','**')
    if len(x)>96 or not re.fullmatch(r'[0-9()+/*-]+',x):raise ValueError
    def walk(n):
        if isinstance(n,ast.Constant) and type(n.value)==int:return Fraction(n.value)
        if isinstance(n,ast.UnaryOp):
            if isinstance(n.op,ast.USub):return -walk(n.operand)
            if isinstance(n.op,ast.UAdd):return walk(n.operand)
        if isinstance(n,ast.BinOp):
            a,b=walk(n.left),walk(n.right)
            if max(a.numerator.bit_length(),b.numerator.bit_length(),a.denominator.bit_length(),b.denominator.bit_length())>128:raise ValueError
            if isinstance(n.op,ast.Add):return a+b
            if isinstance(n.op,ast.Sub):return a-b
            if isinstance(n.op,ast.Mult):return a*b
            if isinstance(n.op,ast.Div):return a/b
            if isinstance(n.op,ast.Pow) and b.denominator==1 and abs(b)<=30 and not(a==0 and b==0):return a**int(b)
        raise ValueError
    return walk(ast.parse(x,mode='eval').body)

def check_arithmetic(q,options,answer):
    try:
        expr=re.sub(r'^(?:计算|求值|求)[：: ]*','',q)
        expr=re.sub(r'(?:的结果是|的值是|的值为|的结果为|得数是|=|＝)?(?:[（(][ ~]*[)）])?[。．. ]*$','',re.sub(r'[\s，,]','',expr))
        if not re.search(r'[-+×÷^*/]|\\times|\\div',expr):return None
        expected=parse(expr)
        if not options:return parse(answer)==expected
        values=list(map(parse,options))
        return len(answer)==1 and [chr(65+i)for i,v in enumerate(values) if v==expected]==[answer]
    except (ValueError,SyntaxError,ArithmeticError,RecursionError):return None
