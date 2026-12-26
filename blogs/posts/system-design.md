---
title: "System Design: Scaling from 1 to 10,000 Users"
date: 2022-05-15
description: "A practical walkthrough of scaling a web system from a single user to 10k concurrent readers — vertical vs horizontal scaling, load balancers, database replication, and caching."
tags: ["System Design", "Backend", "Architecture"]
cover: "/blogs/images/10k-users.png"
draft: false
---

Does anyone want their blog to be read by just 1 user at a time? The answer is **"No"**. System design becomes essential once real traffic arrives. In this post, let's walk through scaling a web app up to **10,000 users**.

## Problems and Solutions

### Problems

Imagine 10,000 users accessing your site at once. Here is what breaks first:

- Massive traffic hits different pages simultaneously, requiring the system to handle many concurrent tasks.
- The website becomes slow — or crashes outright.
- You need a larger database to store accounts, comments, and history.
- Distance introduces network latency for users far from your server.

### Solutions

To extend your system, you can either **scale up (vertically)** or **scale out (horizontally)**:

- **Scaling up (vertically):** Upgrade RAM, CPU, storage, or hardware accelerators on a single machine. It gets expensive quickly and eventually hits a hard physical ceiling.
  - **CPU:** Multi-core processors (e.g., quad-core, octa-core, or Intel Core i9 12th gen with 16 cores / 24 threads) process more requests in parallel.
  - **Storage:**
    - **HDD (Hard Disk Drive):** Magnetic spinning disk with low cost and large capacity, usually over SATA, but relatively slow.
    - **SSD (Solid State Drive):** Flash memory with no moving parts — dramatically faster (especially over PCIe), though pricier per GB.
    - Both HDD and SSD are non-volatile: data stays intact when powered off.
- **Scaling out (horizontally):** Add a second, third, and Nth server. With a bit of configuration, the system scales smoothly and usually costs less than chasing top-end single machines.

## Extending the System Step by Step

### System for 1 User

A basic starting architecture looks like this:

![System architecture for 1 user](/blogs/images/1-user.png)

You buy a domain name and rent a cloud server. Your domain and IP address are mapped together and stored in **DNS (Domain Name System)**.

When a reader types a URL like `https://MinhTuLeHoang.github.io`, the DNS server resolves it to an IP address (for example, `192.111.222.333`). The browser then sends an HTTP request to that IP and waits for a response (like **200 OK** with HTML, JSON, or XML).

### System for 500 Users

![System architecture for 500 users](/blogs/images/500-users.png)

With 500 users, your blog is starting to get noticed. Imagine publishing a post with a small mistake and receiving 100 emails asking about it — replying one by one would be exhausting.

At this stage, it makes sense to store reader accounts and enable comments/chat so readers can discuss freely. In practice, we separate the **database server** from the **application server**. That adds a tiny bit of network hop latency between them, but lets each tier scale independently.

### System for 10k Users

![System architecture for 10k users](/blogs/images/10k-users.png)

At 10k users, we introduce three key building blocks:

1. **Scale out Servers:**
   Serving 10k users from one server is like asking one person to be waiter, cashier, and cook during rush hour. Running multiple servers lets you split responsibilities (e.g., media vs. app traffic) and handle spikes reliably.

2. **Load Balancer:** *(for 2+ servers)*
   DNS now points to the **Load Balancer** instead of a single app server. It distributes incoming requests across healthy servers (for a blog, simple **Round Robin** works great) and adds a layer of resilience against DDoS spikes.

3. **Scale out Databases:**
   - **Option A — Secondary / Backup Database:** Improves availability when one database overloads, though write operations must sync across nodes.
   - **Option B — Primary (Write) + Replicas (Read):** Separate writes to the primary database and reads to replicas. This boosts read throughput, lets you run backups/analytics on replicas with zero downtime, and enables failover if a node goes down.

4. **Caching:**
   When a hot post goes viral, there is no reason to query the database and regenerate HTML 10,000 times. A cache stores the rendered/queried result in memory so subsequent readers get near-instant responses.

## References

- [Scale Your System Part 1](http://www.ines-panker.com/2019/08/03/scaling-1-to-10-000-users.html)
- [Scale Your System Part 2](http://www.ines-panker.com/2019/08/10/scaling-100-000-to-500-M-users.html)
- [Scalability — Harvard Web Development (David Malan)](https://www.youtube.com/watch?v=-W9F__D3oY4)
