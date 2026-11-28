using System;
using System.Collections.Generic;
using System.Linq;

namespace Mining.Logic
{
    [Serializable]
    public class Attempt
    {
        public string module;
        public long at; // unix seconds
        public int score;
        public bool passed;
        public int seconds;
        public List<string> notes = new List<string>();
    }

    [Serializable]
    public class Records
    {
        public string trainee = "";
        public List<Attempt> attempts = new List<Attempt>();

        public void Add(Attempt a)
        {
            attempts.Insert(0, a);
            if (attempts.Count > 200) attempts.RemoveRange(200, attempts.Count - 200);
        }

        public Attempt Best(string module) => attempts.Where(a => a.module == module).OrderByDescending(a => a.score).FirstOrDefault();
        public int Count(string module) => attempts.Count(a => a.module == module);
    }
}
