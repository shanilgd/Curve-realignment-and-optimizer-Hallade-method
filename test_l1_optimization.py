import numpy as np
from scipy.optimize import minimize

# Simulate an existing curve: trapezoid with some noise
N = 30
v_ex = np.zeros(N)
# Transition 1
for i in range(5, 10): v_ex[i] = (i - 4) * 10
# Circular
for i in range(10, 20): v_ex[i] = 50
# Transition 2
for i in range(20, 25): v_ex[i] = 50 - (i - 19) * 10
# Add noise
np.random.seed(42)
v_ex += np.random.normal(0, 3, N)
# Zero ends
v_ex[0:3] = 0
v_ex[-3:] = 0

# Objective L2
D = np.zeros((N-2, N))
for i in range(N-2):
    D[i, i] = 1.0; D[i, i+1] = -2.0; D[i, i+2] = 1.0

P_L2 = 2.0 * (D.T @ D)
def obj_l2(x): return 0.5 * (x.T @ P_L2 @ x)
def jac_l2(x): return P_L2 @ x

# Objective L1 (Pseudo-Huber)
delta = 0.01
def obj_l1(x):
    d2 = D @ x
    return np.sum(np.sqrt(d2**2 + delta**2) - delta)

def jac_l1(x):
    d2 = D @ x
    grad_d2 = d2 / np.sqrt(d2**2 + delta**2)
    return D.T @ grad_d2

# Constraints
# Sum eq
eq_cons = {'type': 'eq', 'fun': lambda x: np.sum(x) - np.sum(v_ex), 'jac': lambda x: np.ones(N)}
# Slew limits
L = np.tril(np.ones((N, N)))
L_shift = np.tril(np.ones((N, N)), -1)
M_slew = -2.0 * L_shift @ L
A_slew = M_slew
base = - (M_slew @ v_ex)

limit = 20.0
lb_slew = np.full(N, -limit) - base
ub_slew = np.full(N, limit) - base

def slew_ineq(x):
    slew = A_slew @ x + base
    return np.concatenate((slew - lb_slew, ub_slew - slew))

slew_cons = {'type': 'ineq', 'fun': slew_ineq}

# Bounds
bounds = [(0, 100) if v_ex[i] >= 0 else (-100, 0) for i in range(N)]

# Solve L2
res_l2 = minimize(obj_l2, v_ex, method='SLSQP', jac=jac_l2, bounds=bounds, constraints=[eq_cons, slew_cons])
x_l2 = res_l2.x

# Solve L1
res_l1 = minimize(obj_l1, v_ex, method='SLSQP', jac=jac_l1, bounds=bounds, constraints=[eq_cons, slew_cons])
x_l1 = res_l1.x

print("L2 Success:", res_l2.success)
print("L1 Success:", res_l1.success)

# Format for output to check visually
print("EXG:", np.round(v_ex).astype(int).tolist())
print("L2 :", np.round(x_l2).astype(int).tolist())
print("L1 :", np.round(x_l1).astype(int).tolist())

