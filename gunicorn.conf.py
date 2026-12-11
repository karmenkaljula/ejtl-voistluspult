import os

bind = '0.0.0.0:' + os.environ.get('PORT', '10000')
workers = 1
worker_class = 'gthread'
threads = 4
timeout = 30
graceful_timeout = 30
keepalive = 5
accesslog = None
errorlog = '-'
capture_output = True
# Referee and view credentials are never written to access logs.
control_socket_disable = True
